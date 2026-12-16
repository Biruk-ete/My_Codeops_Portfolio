import type { AuthenticatedUser } from '../../auth/auth.types';
import type { Order, OrderStatus } from '../../orders/order.types';
import { TRANSITIONS } from '../../orders/order.transitions';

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

      case 'updateStatus': {
        if (!requestedStatus) {
          return false;
        }

        const transition = TRANSITIONS[order.status].find(
          (item) => item.to === requestedStatus,
        );

        if (!transition) {
          return false;
        }

        return transition.roles.some((role) => {
          if (!user.roles.includes(role)) {
            return false;
          }

          switch (role) {
            case 'customer':
              return order.customerId === user.id;

            case 'restaurant':
              return user.restaurantId === order.restaurantId;

            case 'courier':
              return order.courierId === user.id;

            case 'staff':
              return true;

            default:
              return false;
          }
        });
      }

      default: {
        const unreachable: never = action;
        return unreachable;
      }
    }
  }
}
