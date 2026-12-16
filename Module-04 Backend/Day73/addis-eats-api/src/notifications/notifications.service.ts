import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';

import type { Order } from '../orders/order.types';
import type { OrderStatusChangedEvent } from '../orders/order.events';
import type { Restaurant } from '../restaurants/restaurant.types';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectQueue('notifications')
    private readonly notificationsQueue: Queue,
  ) {}

  orderPlaced(order: Order, _restaurant: Restaurant): void {
    void this.notificationsQueue
      .add(
        'order-confirmation',
        {
          orderId: order.id,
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
        this.logger.log(`Order confirmation queued for order ${order.id}`);
      })
      .catch((error: unknown) => {
        this.logger.error(
          `Could not queue order confirmation for order ${order.id}`,
          error instanceof Error ? error.stack : String(error),
        );
      });
  }

  orderStatusChanged(event: OrderStatusChangedEvent): void {
    const { orderId, previousStatus, status } = event;

    void this.notificationsQueue
      .add(
        'order-status-changed',
        {
          orderId,
          previousStatus,
          status,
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
        this.logger.log(
          `Order status notification queued for order ${orderId}`,
        );
      })
      .catch((error: unknown) => {
        this.logger.error(
          `Could not queue order status notification for order ${orderId}`,
          error instanceof Error ? error.stack : String(error),
        );
      });
  }
}
