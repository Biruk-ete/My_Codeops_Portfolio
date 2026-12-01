import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  MAILER_SERVICE,
  type MailerService,
} from '../common/mail/mailer.interface';
import { createOrderConfirmedEmail } from '../common/templates/order-confirmed.template';
import { USER_REPOSITORY } from '../users/user.repository';
import type { UserRepository } from '../users/user.repository';
import type { Order } from '../orders/order.types';
import type { Restaurant } from '../restaurants/restaurant.types';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private readonly sentNotifications = new Set<string>();

  constructor(
    @Inject(MAILER_SERVICE)
    private readonly mailer: MailerService,
    @Inject(USER_REPOSITORY)
    private readonly users: UserRepository,
  ) {}

  orderPlaced(order: Order, restaurant: Restaurant): void {
    const idempotencyKey = `order-confirmed:${order.id}`;

    if (this.sentNotifications.has(idempotencyKey)) {
      return;
    }

    const customer = this.users.findById(order.customerId);

    if (!customer) {
      this.logger.warn(
        `Cannot send order confirmation: customer not found for order ${order.id}`,
      );
      return;
    }

    const email = createOrderConfirmedEmail(order, restaurant);

    this.sentNotifications.add(idempotencyKey);

    void this.mailer
      .send({
        to: customer.email,
        subject: email.subject,
        html: email.html,
        text: email.text,
        idempotencyKey,
      })
      .catch((error: unknown) => {
        this.sentNotifications.delete(idempotencyKey);

        this.logger.error(
          `Order confirmation failed for order ${order.id}`,
          error instanceof Error ? error.stack : String(error),
        );
      });
  }
}
