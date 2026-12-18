import type { UserRole } from '../users/user.types';
import type { OrderStatus } from './order.types';

export interface Transition {
  to: OrderStatus;
  roles: UserRole[];
}

export const TRANSITIONS: Record<OrderStatus, Transition[]> = {
  pending: [
    { to: 'preparing', roles: ['restaurant'] },
    { to: 'cancelled', roles: ['customer', 'restaurant'] },
  ],
  preparing: [
    { to: 'on_the_way', roles: ['courier'] },
    { to: 'cancelled', roles: ['restaurant'] },
  ],
  on_the_way: [{ to: 'delivered', roles: ['courier'] }],
  delivered: [],
  cancelled: [],
};
