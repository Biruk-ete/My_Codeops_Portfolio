import { OrderPolicy } from './order.policy';
import type { AuthenticatedUser } from '../../auth/auth.types';
import type { Order } from '../../orders/order.types';

describe('OrderPolicy', () => {
  let policy: OrderPolicy;

  const customer1: AuthenticatedUser = {
    id: 'user-1',
    email: 'customer1@addiseats.com',
    roles: ['customer'],
  };

  const customer2: AuthenticatedUser = {
    id: 'user-2',
    email: 'customer2@addiseats.com',
    roles: ['customer'],
  };

  const courier: AuthenticatedUser = {
    id: 'user-3',
    email: 'courier@addiseats.com',
    roles: ['courier'],
  };

  const anotherCourier: AuthenticatedUser = {
    id: 'user-6',
    email: 'courier2@addiseats.com',
    roles: ['courier'],
  };

  const restaurant: AuthenticatedUser = {
    id: 'restaurant-user-1',
    email: 'restaurant1@addiseats.com',
    roles: ['restaurant'],
    restaurantId: 1,
  };

  const anotherRestaurant: AuthenticatedUser = {
    id: 'restaurant-user-2',
    email: 'restaurant2@addiseats.com',
    roles: ['restaurant'],
    restaurantId: 2,
  };

  const staff: AuthenticatedUser = {
    id: 'user-4',
    email: 'admin@addiseats.com',
    roles: ['staff'],
  };

  const order: Order = {
    id: 1,
    customerId: 'user-1',
    restaurantId: 1,
    courierId: 'user-3',
    customerName: 'Customer One',
    area: 'Bole',
    status: 'on_the_way',
    dishes: [{ name: 'Doro Wat', priceSantim: 25000 }],
    totalSantim: 25000,
  };

  beforeEach(() => {
    policy = new OrderPolicy();
  });

  describe('read', () => {
    it('allows a customer to read their own order', () => {
      expect(policy.can(customer1, 'read', order)).toBe(true);
    });

    it('denies a customer from reading another customer order', () => {
      expect(policy.can(customer2, 'read', order)).toBe(false);
    });

    it('allows an assigned courier to read an order', () => {
      expect(policy.can(courier, 'read', order)).toBe(true);
    });

    it('denies an unassigned courier from reading an order', () => {
      expect(policy.can(anotherCourier, 'read', order)).toBe(false);
    });
  });

  describe('updateStatus', () => {
    const pendingOrder: Order = {
      ...order,
      status: 'pending',
    };

    const preparingOrder: Order = {
      ...order,
      status: 'preparing',
    };

    const onTheWayOrder: Order = {
      ...order,
      status: 'on_the_way',
    };

    it('allows a restaurant to move its own pending order to preparing', () => {
      expect(
        policy.can(restaurant, 'updateStatus', pendingOrder, 'preparing'),
      ).toBe(true);
    });

    it('allows a customer to cancel their own pending order', () => {
      expect(
        policy.can(customer1, 'updateStatus', pendingOrder, 'cancelled'),
      ).toBe(true);
    });

    it('allows a restaurant to cancel its own pending order', () => {
      expect(
        policy.can(restaurant, 'updateStatus', pendingOrder, 'cancelled'),
      ).toBe(true);
    });

    it('allows an assigned courier to move a preparing order on the way', () => {
      expect(
        policy.can(courier, 'updateStatus', preparingOrder, 'on_the_way'),
      ).toBe(true);
    });

    it('allows a restaurant to cancel its own preparing order', () => {
      expect(
        policy.can(restaurant, 'updateStatus', preparingOrder, 'cancelled'),
      ).toBe(true);
    });

    it('allows an assigned courier to deliver an on-the-way order', () => {
      expect(
        policy.can(courier, 'updateStatus', onTheWayOrder, 'delivered'),
      ).toBe(true);
    });

    it('denies a customer from cancelling another customer order', () => {
      expect(
        policy.can(customer2, 'updateStatus', pendingOrder, 'cancelled'),
      ).toBe(false);
    });

    it('denies a restaurant from updating another restaurant order', () => {
      expect(
        policy.can(
          anotherRestaurant,
          'updateStatus',
          pendingOrder,
          'preparing',
        ),
      ).toBe(false);
    });

    it('denies a restaurant from cancelling another restaurant order', () => {
      expect(
        policy.can(
          anotherRestaurant,
          'updateStatus',
          pendingOrder,
          'cancelled',
        ),
      ).toBe(false);
    });

    it('denies an unassigned courier from moving an order on the way', () => {
      expect(
        policy.can(
          anotherCourier,
          'updateStatus',
          preparingOrder,
          'on_the_way',
        ),
      ).toBe(false);
    });

    it('denies an unassigned courier from delivering an order', () => {
      expect(
        policy.can(anotherCourier, 'updateStatus', onTheWayOrder, 'delivered'),
      ).toBe(false);
    });

    it('denies a customer from changing an order to preparing', () => {
      expect(
        policy.can(customer1, 'updateStatus', pendingOrder, 'preparing'),
      ).toBe(false);
    });

    it('denies a courier from delivering an order that is still preparing', () => {
      expect(
        policy.can(courier, 'updateStatus', preparingOrder, 'delivered'),
      ).toBe(false);
    });

    it('denies a restaurant from moving an order directly to on_the_way', () => {
      expect(
        policy.can(restaurant, 'updateStatus', pendingOrder, 'on_the_way'),
      ).toBe(false);
    });

    it('denies updates without a requested status', () => {
      expect(policy.can(restaurant, 'updateStatus', pendingOrder)).toBe(false);
    });
  });

  describe('cancel', () => {
    it('allows a customer to cancel their own pending order', () => {
      expect(
        policy.can(customer1, 'cancel', { ...order, status: 'pending' }),
      ).toBe(true);
    });

    it('denies a customer from cancelling another customer order', () => {
      expect(
        policy.can(customer2, 'cancel', { ...order, status: 'pending' }),
      ).toBe(false);
    });

    it('denies a customer from cancelling an order that is not pending', () => {
      expect(policy.can(customer1, 'cancel', order)).toBe(false);
    });

    it('denies a courier from cancelling an order', () => {
      expect(policy.can(courier, 'cancel', order)).toBe(false);
    });
  });

  describe('staff', () => {
    it('allows staff to perform every action', () => {
      expect(policy.can(staff, 'read', order)).toBe(true);
      expect(policy.can(staff, 'updateStatus', order)).toBe(true);
      expect(policy.can(staff, 'cancel', order)).toBe(true);
    });
  });
});
