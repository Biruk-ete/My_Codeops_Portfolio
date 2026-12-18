import { jest } from '@jest/globals';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { OrderPolicyGuard } from './order-policy.guard';
import { OrderPolicy } from '../common/policies/order.policy';
import { OrderService } from './order.service';
import { OrderNotFoundError } from './order.errors';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { Order, OrderStatus } from './order.types';

describe('OrderPolicyGuard', () => {
  let guard: OrderPolicyGuard;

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

  const reflector = {
    get: jest.fn(),
  };

  const orderService = {
    find: jest.fn(),
  };

  const orderPolicy = new OrderPolicy();

  const request: {
    user: AuthenticatedUser;
    params: { id: string };
    body: { status?: OrderStatus };
    order?: Order;
  } = {
    user: customer1,
    params: { id: '1' },
    body: {},
  };

  const context = {
    getHandler: jest.fn(),
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;

  beforeEach(() => {
    jest.clearAllMocks();

    guard = new OrderPolicyGuard(
      reflector as unknown as Reflector,
      orderService as unknown as OrderService,
      orderPolicy,
    );

    orderService.find.mockReturnValue(order);
    request.user = customer1;
    request.body = {};
    delete request.order;
  });

  it('allows a customer to read their own order', () => {
    reflector.get.mockReturnValue('read');

    expect(guard.canActivate(context)).toBe(true);
    expect(request).toHaveProperty('order', order);
  });

  it('returns 404 when a customer reads another customer order', () => {
    reflector.get.mockReturnValue('read');
    request.user = customer2;

    expect(() => guard.canActivate(context)).toThrow(OrderNotFoundError);
  });

  it('returns 403 when a customer tries an unauthorized update', () => {
    reflector.get.mockReturnValue('updateStatus');
    request.body.status = 'delivered';

    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('allows a restaurant to move its own pending order to preparing', () => {
    reflector.get.mockReturnValue('updateStatus');
    request.user = restaurant;
    request.body.status = 'preparing';
    orderService.find.mockReturnValue({
      ...order,
      status: 'pending',
    });

    expect(guard.canActivate(context)).toBe(true);
    expect(request.order?.status).toBe('pending');
  });

  it('allows a restaurant to cancel its own pending order', () => {
    reflector.get.mockReturnValue('updateStatus');
    request.user = restaurant;
    request.body.status = 'cancelled';
    orderService.find.mockReturnValue({
      ...order,
      status: 'pending',
    });

    expect(guard.canActivate(context)).toBe(true);
  });

  it('allows a customer to cancel their own pending order', () => {
    reflector.get.mockReturnValue('updateStatus');
    request.user = customer1;
    request.body.status = 'cancelled';
    orderService.find.mockReturnValue({
      ...order,
      status: 'pending',
    });

    expect(guard.canActivate(context)).toBe(true);
  });

  it('denies a restaurant from updating another restaurant order', () => {
    reflector.get.mockReturnValue('updateStatus');
    request.user = restaurant;
    request.body.status = 'preparing';
    orderService.find.mockReturnValue({
      ...order,
      restaurantId: 2,
      status: 'pending',
    });

    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('allows an assigned courier to move a preparing order on the way', () => {
    reflector.get.mockReturnValue('updateStatus');
    request.user = courier;
    request.body.status = 'on_the_way';
    orderService.find.mockReturnValue({
      ...order,
      status: 'preparing',
    });

    expect(guard.canActivate(context)).toBe(true);
  });

  it('allows an assigned courier to mark an on-the-way order delivered', () => {
    reflector.get.mockReturnValue('updateStatus');
    request.user = courier;
    request.body.status = 'delivered';

    expect(guard.canActivate(context)).toBe(true);
  });

  it('denies a courier from skipping the preparing to on-the-way transition', () => {
    reflector.get.mockReturnValue('updateStatus');
    request.user = courier;
    request.body.status = 'delivered';
    orderService.find.mockReturnValue({
      ...order,
      status: 'preparing',
    });

    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('allows an assigned courier to read an order', () => {
    reflector.get.mockReturnValue('read');
    request.user = courier;

    expect(guard.canActivate(context)).toBe(true);
  });

  it('returns 404 when the order does not exist', () => {
    reflector.get.mockReturnValue('read');
    orderService.find.mockImplementation(() => {
      throw new OrderNotFoundError(999);
    });

    expect(() => guard.canActivate(context)).toThrow(OrderNotFoundError);
  });

  it('allows requests without an order action', () => {
    reflector.get.mockReturnValue(undefined);

    expect(guard.canActivate(context)).toBe(true);
    expect(orderService.find).not.toHaveBeenCalled();
  });
});
