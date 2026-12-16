import type { Order, OrderStatus } from './order.types';

export const ORDER_STATUS_CHANGED = 'order.status_changed';
export const ORDER_CREATED = 'order.created';
export const DISH_UPDATED = 'dish.updated';

export class DishUpdatedEvent {
  constructor(
    public readonly dishId: number,
    public readonly restaurantId: number,
    public readonly name: string,
    public readonly priceSantim: number,
  ) {}
}

export class OrderStatusChangedEvent {
  constructor(
    public readonly orderId: number,
    public readonly previousStatus: OrderStatus,
    public readonly status: OrderStatus,
    public readonly requestId?: string,
  ) {}
}

export class OrderCreatedEvent {
  public readonly orderId: number;
  public readonly restaurantId: number;
  public readonly customerName: string;
  public readonly area: string;
  public readonly dishes: Order['dishes'];
  public readonly totalSantim: number;

  constructor(order: Order) {
    this.orderId = order.id;
    this.restaurantId = order.restaurantId;
    this.customerName = order.customerName;
    this.area = order.area;
    this.dishes = order.dishes;
    this.totalSantim = order.totalSantim;
  }
}
