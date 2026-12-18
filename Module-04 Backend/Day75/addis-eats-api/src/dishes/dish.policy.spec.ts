import type { AuthenticatedUser } from '../auth/auth.types';
import type { Dish } from './dish.types';
import { DishPolicy } from './dish.policy';

describe('DishPolicy', () => {
  let policy: DishPolicy;

  const restaurantUser: AuthenticatedUser = {
    id: 'restaurant-1',
    email: 'restaurant@example.com',
    roles: ['restaurant'],
    restaurantId: 1,
  };

  const anotherRestaurantUser: AuthenticatedUser = {
    id: 'restaurant-2',
    email: 'another@example.com',
    roles: ['restaurant'],
    restaurantId: 2,
  };

  const staffUser: AuthenticatedUser = {
    id: 'staff-1',
    email: 'staff@example.com',
    roles: ['staff'],
  };

  const dish: Dish = {
    id: 1,
    restaurantId: 1,
    name: 'Doro Wat',
    priceSantim: 25000,
  };

  beforeEach(() => {
    policy = new DishPolicy();
  });

  it('should allow a restaurant to update its own dish', () => {
    expect(policy.canUpdate(restaurantUser, dish)).toBe(true);
  });

  it('should allow staff to update any dish', () => {
    expect(policy.canUpdate(staffUser, dish)).toBe(true);
  });

  it('should deny a restaurant from updating another restaurant dish', () => {
    expect(policy.canUpdate(anotherRestaurantUser, dish)).toBe(false);
  });

  it('should deny a user without the restaurant or staff role', () => {
    const customer: AuthenticatedUser = {
      id: 'customer-1',
      email: 'customer@example.com',
      roles: ['customer'],
      restaurantId: 1,
    };

    expect(policy.canUpdate(customer, dish)).toBe(false);
  });

  it('should deny a restaurant user without an assigned restaurant', () => {
    const userWithoutRestaurant: AuthenticatedUser = {
      id: 'restaurant-1',
      email: 'restaurant@example.com',
      roles: ['restaurant'],
    };

    expect(policy.canUpdate(userWithoutRestaurant, dish)).toBe(false);
  });
});
