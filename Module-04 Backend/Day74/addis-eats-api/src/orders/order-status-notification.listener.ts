import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';

import { NotificationsService } from '../notifications/notifications.service';
import {
  ORDER_STATUS_CHANGED,
  type OrderStatusChangedEvent,
} from './order.events';

@Injectable()
export class OrderStatusNotificationListener {
  constructor(private readonly notificationsService: NotificationsService) {}

  @OnEvent(ORDER_STATUS_CHANGED)
  handleOrderStatusChanged(event: OrderStatusChangedEvent): void {
    this.notificationsService.orderStatusChanged(event);
  }
}
