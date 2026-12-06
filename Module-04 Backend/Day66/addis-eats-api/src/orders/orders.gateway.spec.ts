import { jest } from '@jest/globals';
import { WsException } from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Server, Socket } from 'socket.io';

import { OrdersGateway } from './orders.gateway';
import { OrderService } from './order.service';
import { OrderPolicy } from '../common/policies/order.policy';
import { OrderNotFoundError } from './order.errors';
import {
  ORDER_CREATED,
  ORDER_STATUS_CHANGED,
  OrderCreatedEvent,
  OrderStatusChangedEvent,
} from './order.events';
import type { AuthenticatedUser, JwtPayload } from '../auth/auth.types';
import type { Order } from './order.types';

describe('OrdersGateway', () => {
  let gateway: OrdersGateway;

  const customer: AuthenticatedUser = {
    id: 'user-1',
    email: 'customer1@addiseats.com',
    roles: ['customer'],
  };

  const anotherCustomer: AuthenticatedUser = {
    id: 'user-2',
    email: 'customer2@addiseats.com',
    roles: ['customer'],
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

  const jwtService = {
    verifyAsync: jest.fn<() => Promise<JwtPayload>>(),
  };

  const configService = {
    getOrThrow: jest.fn().mockReturnValue('test-access-secret'),
  };

  const orderService = {
    find: jest.fn(),
  };

  const orderPolicy = new OrderPolicy();

  const createClient = () => {
    const client = {
      id: 'socket-1',
      handshake: {
        auth: {
          token: 'valid-access-token',
        },
      },
      data: {},
      join: jest.fn(),
      disconnect: jest.fn(),
    };

    return client as unknown as Socket;
  };

  const validPayload: JwtPayload = {
    sub: customer.id,
    email: customer.email,
    roles: customer.roles,
    type: 'access',
  };

  beforeEach(() => {
    jest.clearAllMocks();

    gateway = new OrdersGateway(
      jwtService as unknown as JwtService,
      configService as unknown as ConfigService,
      orderService as unknown as OrderService,
      orderPolicy,
    );

    orderService.find.mockReturnValue(order);
    jwtService.verifyAsync.mockResolvedValue(validPayload);
  });

  describe('handleConnection', () => {
    it('should authenticate a valid client and join its user room', async () => {
      const client = createClient();

      await gateway.handleConnection(client);

      expect(jwtService.verifyAsync).toHaveBeenCalledWith(
        'valid-access-token',
        {
          secret: 'test-access-secret',
          algorithms: ['HS256'],
          issuer: 'addis-eats',
        },
      );

      expect(client.data.user).toEqual(customer);
      expect(client.join).toHaveBeenCalledWith('user:user-1');
      expect(client.disconnect).not.toHaveBeenCalled();
    });

    it('should disconnect a client without an access token', async () => {
      const client = createClient();
      client.handshake.auth = {};

      await gateway.handleConnection(client);

      expect(client.disconnect).toHaveBeenCalledWith(true);
      expect(client.join).not.toHaveBeenCalled();
    });

    it('should disconnect a client with an invalid token', async () => {
      const client = createClient();

      jwtService.verifyAsync.mockRejectedValue(new Error('Invalid token'));

      await gateway.handleConnection(client);

      expect(client.disconnect).toHaveBeenCalledWith(true);
      expect(client.join).not.toHaveBeenCalled();
    });

    it('should join the restaurant room for a restaurant user', async () => {
      const client = createClient();

      const restaurantPayload: JwtPayload = {
        sub: 'restaurant-user-1',
        email: 'restaurant1@addiseats.com',
        roles: ['restaurant'],
        restaurantId: 1,
        type: 'access',
      };

      jwtService.verifyAsync.mockResolvedValue(restaurantPayload);

      await gateway.handleConnection(client);

      expect(client.join).toHaveBeenCalledWith('user:restaurant-user-1');
      expect(client.join).toHaveBeenCalledWith('restaurant:1');
    });
  });

  describe('watchOrder', () => {
    it('should allow a customer to watch their own order', async () => {
      const client = createClient();
      client.data.user = customer;

      const result = await gateway.watchOrder(client, {
        orderId: 1,
      });

      expect(orderService.find).toHaveBeenCalledWith(1);
      expect(client.join).toHaveBeenCalledWith('order:1');
      expect(result).toEqual({
        event: 'watchOrder',
        data: { orderId: 1 },
      });
    });

    it('should reject a customer trying to watch another customer order', async () => {
      const client = createClient();
      client.data.user = anotherCustomer;

      await expect(gateway.watchOrder(client, { orderId: 1 })).rejects.toThrow(
        WsException,
      );

      expect(client.join).not.toHaveBeenCalled();
    });

    it('should reject a client that is not authenticated', async () => {
      const client = createClient();

      await expect(gateway.watchOrder(client, { orderId: 1 })).rejects.toThrow(
        'Unauthorized',
      );

      expect(orderService.find).not.toHaveBeenCalled();
      expect(client.join).not.toHaveBeenCalled();
    });

    it('should reject an invalid order ID', async () => {
      const client = createClient();
      client.data.user = customer;

      await expect(gateway.watchOrder(client, { orderId: 0 })).rejects.toThrow(
        'Invalid order ID',
      );

      expect(orderService.find).not.toHaveBeenCalled();
    });

    it('should return not found when the order does not exist', async () => {
      const client = createClient();
      client.data.user = customer;

      orderService.find.mockImplementation(() => {
        throw new OrderNotFoundError(999);
      });

      await expect(
        gateway.watchOrder(client, { orderId: 999 }),
      ).rejects.toThrow('Not found');

      expect(client.join).not.toHaveBeenCalled();
    });
  });

  describe('handleOrderCreated', () => {
    it('should broadcast a new order only to its restaurant room', () => {
      const emit = jest.fn();
      const to = jest.fn().mockReturnValue({ emit });

      gateway.server = { to } as unknown as Server;

      const newOrder: Order = {
        ...order,
        id: 10,
        restaurantId: 2,
        status: 'pending',
      };

      const event = new OrderCreatedEvent(newOrder);

      gateway.handleOrderCreated(event);

      expect(to).toHaveBeenCalledTimes(1);
      expect(to).toHaveBeenCalledWith('restaurant:2');
      expect(to).not.toHaveBeenCalledWith('restaurant:1');
      expect(emit).toHaveBeenCalledWith(ORDER_CREATED, event);
    });
  });

  describe('handleOrderStatusChanged', () => {
    it('should broadcast an order status event to the correct room', () => {
      const emit = jest.fn();
      const to = jest.fn().mockReturnValue({ emit });

      gateway.server = { to } as unknown as Server;

      const event = new OrderStatusChangedEvent(1, 'on_the_way', 'delivered');

      gateway.handleOrderStatusChanged(event);

      expect(to).toHaveBeenCalledWith('order:1');
      expect(emit).toHaveBeenCalledWith(ORDER_STATUS_CHANGED, event);
    });
  });
});
