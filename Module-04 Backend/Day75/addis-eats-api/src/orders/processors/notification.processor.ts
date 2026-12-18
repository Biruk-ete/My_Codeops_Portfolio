import { Inject, Injectable, OnModuleDestroy, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { PinoLogger } from 'nestjs-pino';
import type { Job } from 'bullmq';
import Redis from 'ioredis';
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';

import {
  MAILER_SERVICE,
  type MailerService,
} from '../../common/mail/mailer.interface';
import { createOrderConfirmedEmail } from '../../common/templates/order-confirmed.template';
import { ORDER_REPOSITORY } from '../order.repository';
import type { OrderRepository } from '../order.repository';
import { RESTAURANT_REPOSITORY } from '../../restaurants/restaurant.repository';
import type { RestaurantRepository } from '../../restaurants/restaurant.repository';
import { USER_REPOSITORY } from '../../users/user.repository';
import type { UserRepository } from '../../users/user.repository';
import type { OrderStatus } from '../order.types';

interface OrderConfirmationJob {
  orderId: number;
  requestId?: string;
}

interface OrderStatusChangedJob {
  orderId: number;
  previousStatus: OrderStatus;
  status: OrderStatus;
  requestId?: string;
}

type NotificationJob = OrderConfirmationJob | OrderStatusChangedJob;

const RELEASE_LOCK_SCRIPT = `
  if redis.call('GET', KEYS[1]) == ARGV[1] then
    return redis.call('DEL', KEYS[1])
  end
  return 0
`;

export const NOTIFICATION_REDIS = 'NOTIFICATION_REDIS';

@Injectable()
@Processor('notifications')
export class NotificationProcessor
  extends WorkerHost
  implements OnModuleDestroy
{
  private readonly redis: Redis;

  constructor(
    private readonly configService: ConfigService,
    @Inject(ORDER_REPOSITORY)
    private readonly orders: OrderRepository,
    @Inject(RESTAURANT_REPOSITORY)
    private readonly restaurants: RestaurantRepository,
    @Inject(USER_REPOSITORY)
    private readonly users: UserRepository,
    @Inject(MAILER_SERVICE)
    private readonly mailer: MailerService,
    private readonly logger: PinoLogger,
    @Optional()
    @Inject(NOTIFICATION_REDIS)
    redis?: Redis,
  ) {
    super();

    this.logger.setContext(NotificationProcessor.name);

    this.redis =
      redis ??
      new Redis({
        host: configService.get<string>('REDIS_HOST', 'localhost'),
        port: Number(configService.get<string>('REDIS_PORT', '6379')),
        maxRetriesPerRequest: null,
      });
  }

  async process(job: Job<NotificationJob>): Promise<void> {
    const start = performance.now();
    const attempt = job.attemptsMade + 1;
    const jobId = job.id ?? 'unknown';

    const requestId = job.data.requestId;

    let orderId: number | undefined;
    let lockKey: string | undefined;
    let lockToken: string | undefined;

    const logContext = {
      jobId,
      jobName: job.name,
      attempt,
      ...(requestId ? { requestId } : {}),
    };

    try {
      if (job.name === 'order-status-changed') {
        const {
          orderId: statusOrderId,
          previousStatus,
          status,
        } = job.data as OrderStatusChangedJob;

        this.logger.info(
          {
            ...logContext,
            orderId: statusOrderId,
            previousStatus,
            status,
            durationMs: Number((performance.now() - start).toFixed(2)),
          },
          'Order status notification accepted for future delivery',
        );

        return;
      }

      if (job.name !== 'order-confirmation') {
        throw new Error(`Unsupported notification job: ${job.name}`);
      }

      orderId = (job.data as OrderConfirmationJob).orderId;

      const idempotencyKey = `order-confirmed:${orderId}`;
      const statusKey = `notification:${idempotencyKey}`;

      lockKey = `notification-lock:${idempotencyKey}`;
      lockToken = randomUUID();

      const lockAcquired = await this.redis.set(
        lockKey,
        lockToken,
        'EX',
        300,
        'NX',
      );

      if (lockAcquired !== 'OK') {
        const notificationStatus = await this.redis.get(statusKey);

        if (notificationStatus === 'sent') {
          this.logger.info(
            {
              ...logContext,
              orderId,
              durationMs: Number((performance.now() - start).toFixed(2)),
            },
            'Notification already sent',
          );
          return;
        }

        throw new Error(
          `Notification for order ${orderId} is already being processed.`,
        );
      }

      const notificationStatus = await this.redis.get(statusKey);

      if (notificationStatus === 'sent') {
        this.logger.info(
          {
            ...logContext,
            orderId,
            durationMs: Number((performance.now() - start).toFixed(2)),
          },
          'Notification already sent',
        );
        return;
      }

      const order = this.orders.byId(orderId);

      if (!order) {
        throw new Error(`Order ${orderId} not found.`);
      }

      const customer = this.users.findById(order.customerId);

      if (!customer) {
        throw new Error(`Customer ${order.customerId} not found.`);
      }

      const restaurant = this.restaurants.byId(order.restaurantId);

      if (!restaurant) {
        throw new Error(`Restaurant ${order.restaurantId} not found.`);
      }

      const email = createOrderConfirmedEmail(
        order,
        restaurant,
        this.configService.get<string>('APP_BASE_URL', 'http://localhost:3000'),
      );

      await this.mailer.send({
        to: customer.email,
        subject: email.subject,
        html: email.html,
        text: email.text,
        idempotencyKey,
      });

      await this.redis.set(statusKey, 'sent');

      const durationMs = Number((performance.now() - start).toFixed(2));

      this.logger.info(
        {
          ...logContext,
          orderId,
          durationMs,
        },
        'Notification job completed',
      );
    } catch (error) {
      const durationMs = Number((performance.now() - start).toFixed(2));

      this.logger.error(
        {
          ...logContext,
          ...(orderId !== undefined ? { orderId } : {}),
          durationMs,
          err: error,
        },
        'Notification job failed',
      );

      throw error;
    } finally {
      if (lockKey && lockToken) {
        await this.redis.eval(RELEASE_LOCK_SCRIPT, 1, lockKey, lockToken);
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.redis.quit();
  }
}
