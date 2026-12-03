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

  const restaurant: AuthenticatedUser = {
    id: 'restaurant-user-1',
    email: 'restaurant1@addiseats.com',
    roles: ['restaurant'],
    restaurantId: 1,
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

  it('should allow a customer to read their own order', () => {
    expect(policy.can(customer1, 'read', order)).toBe(true);
  });

  it('should deny a customer from reading another customer order', () => {
    expect(policy.can(customer2, 'read', order)).toBe(false);
  });

  it('should allow an assigned courier to read an order', () => {
    expect(policy.can(courier, 'read', order)).toBe(true);
  });

  it('should deny an unassigned courier from reading an order', () => {
    const anotherCourier: AuthenticatedUser = {
      id: 'user-6',
      email: 'courier2@addiseats.com',
      roles: ['courier'],
    };

    expect(policy.can(anotherCourier, 'read', order)).toBe(false);
  });

  it('should allow a restaurant to confirm its own pending order', () => {
    const pendingOrder: Order = {
      ...order,
      status: 'pending',
    };

    expect(
      policy.can(restaurant, 'updateStatus', pendingOrder, 'confirmed'),
    ).toBe(true);
  });

  it('should allow a restaurant to refuse its own pending order', () => {
    const pendingOrder: Order = {
      ...order,
      status: 'pending',
    };

    expect(
      policy.can(restaurant, 'updateStatus', pendingOrder, 'refused'),
    ).toBe(true);
  });

  it('should deny a restaurant from updating another restaurant order', () => {
    const pendingOrder: Order = {
      ...order,
      status: 'pending',
      restaurantId: 2,
    };

    expect(
      policy.can(restaurant, 'updateStatus', pendingOrder, 'confirmed'),
    ).toBe(false);
  });

  it('should deny a restaurant from updating an order that is not pending', () => {
    expect(policy.can(restaurant, 'updateStatus', order, 'confirmed')).toBe(
      false,
    );
  });

  it('should deny a restaurant from using an invalid target status', () => {
    const pendingOrder: Order = {
      ...order,
      status: 'pending',
    };

    expect(
      policy.can(restaurant, 'updateStatus', pendingOrder, 'preparing'),
    ).toBe(false);
  });

  it('should deny a restaurant from updating an order without a requested status', () => {
    const pendingOrder: Order = {
      ...order,
      status: 'pending',
    };

    expect(policy.can(restaurant, 'updateStatus', pendingOrder)).toBe(false);
  });

  it('should deny an assigned courier from moving a preparing order on the way', () => {
    const preparingOrder: Order = {
      ...order,
      status: 'preparing',
    };

    expect(
      policy.can(courier, 'updateStatus', preparingOrder, 'on_the_way'),
    ).toBe(false);
  });

  it('should allow an assigned courier to mark an on-the-way order delivered', () => {
    expect(policy.can(courier, 'updateStatus', order, 'delivered')).toBe(true);
  });

  it('should deny an unassigned courier from marking an order delivered', () => {
    const anotherCourier: AuthenticatedUser = {
      id: 'user-6',
      email: 'courier2@addiseats.com',
      roles: ['courier'],
    };

    expect(policy.can(anotherCourier, 'updateStatus', order, 'delivered')).toBe(
      false,
    );
  });

  it('should deny a courier from using an invalid target status', () => {
    expect(policy.can(courier, 'updateStatus', order, 'confirmed')).toBe(false);
  });

  it('should deny a courier from delivering an order that is still preparing', () => {
    const preparingOrder: Order = {
      ...order,
      status: 'preparing',
    };

    expect(
      policy.can(courier, 'updateStatus', preparingOrder, 'delivered'),
    ).toBe(false);
  });

  it('should deny a customer from updating an order', () => {
    expect(policy.can(customer1, 'updateStatus', order, 'delivered')).toBe(
      false,
    );
  });

  it('should allow a customer to cancel their own pending order', () => {
    const pendingOrder: Order = {
      ...order,
      status: 'pending',
    };

    expect(policy.can(customer1, 'cancel', pendingOrder)).toBe(true);
  });

  it('should deny a customer from cancelling another customer order', () => {
    const pendingOrder: Order = {
      ...order,
      status: 'pending',
    };

    expect(policy.can(customer2, 'cancel', pendingOrder)).toBe(false);
  });

  it('should deny a customer from cancelling an order that is not pending', () => {
    expect(policy.can(customer1, 'cancel', order)).toBe(false);
  });

  it('should deny a courier from cancelling an order', () => {
    expect(policy.can(courier, 'cancel', order)).toBe(false);
  });

  it('should allow staff to perform every action', () => {
    expect(policy.can(staff, 'read', order)).toBe(true);
    expect(policy.can(staff, 'updateStatus', order)).toBe(true);
    expect(policy.can(staff, 'cancel', order)).toBe(true);
  });
});
