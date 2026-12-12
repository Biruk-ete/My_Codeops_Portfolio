import type { AuthenticatedUser } from '../../auth/auth.types';
import type { Order, OrderStatus } from '../../orders/order.types';

export type OrderAction = 'read' | 'cancel' | 'updateStatus';

export class OrderPolicy {
  can(
    user: AuthenticatedUser,
    action: OrderAction,
    order: Order,
    requestedStatus?: OrderStatus,
  ): boolean {
    if (user.roles.includes('staff')) {
      return true;
    }

    switch (action) {
      case 'read':
        return (
          (user.roles.includes('customer') && order.customerId === user.id) ||
          (user.roles.includes('courier') && order.courierId === user.id)
        );

      case 'cancel':
        return (
          user.roles.includes('customer') &&
          order.customerId === user.id &&
          order.status === 'pending'
        );

      case 'updateStatus':
        if (
          user.roles.includes('restaurant') &&
          user.restaurantId === order.restaurantId &&
          order.status === 'pending' &&
          (requestedStatus === 'confirmed' || requestedStatus === 'refused')
        ) {
          return true;
        }

        return (
          user.roles.includes('courier') &&
          user.id === order.courierId &&
          order.status === 'on_the_way' &&
          requestedStatus === 'delivered'
        );

      default: {
        const unreachable: never = action;
        return unreachable;
      }
    }
  }
}
