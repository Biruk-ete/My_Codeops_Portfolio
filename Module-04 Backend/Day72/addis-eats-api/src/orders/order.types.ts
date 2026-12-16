import type { Area } from '../restaurants/restaurant.types';
export type { Area } from '../restaurants/restaurant.types';

export const ORDER_STATUSES = [
  'pending',
  'preparing',
  'on_the_way',
  'delivered',
  'cancelled',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export interface Dish {
  name: string;
  priceSantim: number;
}

export interface Order {
  readonly id: number;
  customerId: string;
  restaurantId: number;
  courierId?: string;
  customerName: string;
  area: Area;
  status: OrderStatus;
  dishes: Dish[];
  telebirrPhone?: string;
  totalSantim: number;
}
