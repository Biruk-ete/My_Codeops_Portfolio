import type { AuthenticatedUser } from '../auth/auth.types';
import type { Dish } from './dish.types';

export class DishPolicy {
  canUpdate(user: AuthenticatedUser, dish: Dish): boolean {
    if (user.roles.includes('staff')) {
      return true;
    }

    return (
      user.roles.includes('restaurant') &&
      user.restaurantId === dish.restaurantId
    );
  }
}
