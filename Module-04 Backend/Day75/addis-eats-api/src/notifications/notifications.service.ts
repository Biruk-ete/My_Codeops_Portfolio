import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { PinoLogger } from 'nestjs-pino';
import type { Queue } from 'bullmq';

import type { Order } from '../orders/order.types';
import type { OrderStatusChangedEvent } from '../orders/order.events';
import type { Restaurant } from '../restaurants/restaurant.types';

@Injectable()
export class NotificationsService {
  constructor(
    @InjectQueue('notifications')
    private readonly notificationsQueue: Queue,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(NotificationsService.name);
  }

  orderPlaced(order: Order, _restaurant: Restaurant, requestId?: string): void {
    void this.notificationsQueue
      .add(
        'order-confirmation',
        {
          orderId: order.id,
          ...(requestId ? { requestId } : {}),
        },
        {
          jobId: `order-confirmed-${order.id}`,
          attempts: 5,
          backoff: {
            type: 'exponential',
            delay: 2_000,
          },
          removeOnComplete: 1_000,
          removeOnFail: false,
        },
      )
      .then(() => {
        this.logger.info(
          {
            orderId: order.id,
            ...(requestId ? { requestId } : {}),
          },
          'Order confirmation queued',
        );
      })
      .catch((error: unknown) => {
        this.logger.error(
          {
            orderId: order.id,
            ...(requestId ? { requestId } : {}),
            err: error,
          },
          'Could not queue order confirmation',
        );
      });
  }

  orderStatusChanged(event: OrderStatusChangedEvent): void {
    const { orderId, previousStatus, status, requestId } = event;

    void this.notificationsQueue
      .add(
        'order-status-changed',
        {
          orderId,
          previousStatus,
          status,
          ...(requestId ? { requestId } : {}),
        },
        {
          jobId: `order-status-${orderId}-${status}`,
          attempts: 5,
          backoff: {
            type: 'exponential',
            delay: 2_000,
          },
          removeOnComplete: 1_000,
          removeOnFail: false,
        },
      )
      .then(() => {
        this.logger.info(
          {
            orderId,
            previousStatus,
            status,
            ...(requestId ? { requestId } : {}),
          },
          'Order status notification queued',
        );
      })
      .catch((error: unknown) => {
        this.logger.error(
          {
            orderId,
            previousStatus,
            status,
            ...(requestId ? { requestId } : {}),
            err: error,
          },
          'Could not queue order status notification',
        );
      });
  }
}
