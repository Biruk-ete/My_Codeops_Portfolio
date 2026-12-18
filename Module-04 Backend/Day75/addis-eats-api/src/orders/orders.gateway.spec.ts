import { jest } from '@jest/globals';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { Server, Socket } from 'socket.io';

import type { AuthenticatedUser, JwtPayload } from '../auth/auth.types';
import type { AiService } from '../common/ai/ai.types';
import { DishesService } from '../dishes/dishes.service';
import { DishDescriptionCache } from '../dishes/dish-description.cache';
import { OrderPolicy } from '../common/policies/order.policy';
import {
  DISH_UPDATED,
  ORDER_CREATED,
  ORDER_STATUS_CHANGED,
  DishUpdatedEvent,
  OrderCreatedEvent,
  OrderStatusChangedEvent,
} from './order.events';
import { OrderNotFoundError } from './order.errors';
import { OrderService } from './order.service';
import type { Order } from './order.types';
import { OrdersGateway } from './orders.gateway';

describe('OrdersGateway', () => {
  let gateway: OrdersGateway;
  let descriptionCache: DishDescriptionCache;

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

  const restaurantUser: AuthenticatedUser = {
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

  const dish = {
    id: 1,
    restaurantId: 1,
    name: 'Doro Wat',
    priceSantim: 25000,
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

  const dishesService = {
    findOne: jest.fn(),
    createDescriptionSuggestion: jest.fn(),
  };

  const aiService = {
    streamDescription: jest.fn<AiService['streamDescription']>(),
    getDishDescriptionMetadata: jest
      .fn<AiService['getDishDescriptionMetadata']>()
      .mockReturnValue({
        model: 'fake',
        promptVersion: 'dish-description-v1',
      }),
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
      emit: jest.fn(),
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

  async function* descriptionStream(pieces: string[]): AsyncGenerator<string> {
    for (const piece of pieces) {
      yield piece;
    }
  }

  async function* failingDescriptionStream(): AsyncGenerator<string> {
    yield 'Doro Wat is ';
    throw new Error('AI provider unavailable');
  }

  beforeEach(() => {
    jest.clearAllMocks();

    descriptionCache = new DishDescriptionCache();

    gateway = new OrdersGateway(
      jwtService as unknown as JwtService,
      configService as unknown as ConfigService,
      orderService as unknown as OrderService,
      orderPolicy,
      dishesService as unknown as DishesService,
      descriptionCache,
      aiService as unknown as AiService,
    );

    orderService.find.mockReturnValue(order);
    dishesService.findOne.mockReturnValue(dish);

    aiService.streamDescription.mockReturnValue(
      descriptionStream(['Doro Wat', ' is delicious']),
    );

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
        sub: restaurantUser.id,
        email: restaurantUser.email,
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
        'Not found',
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

  describe('draftDishDescription', () => {
    it('should stream and save a pending suggestion with audit metadata', async () => {
      const client = createClient();
      client.data.user = restaurantUser;

      await gateway.draftDishDescription(client, { dishId: 1 });

      expect(dishesService.findOne).toHaveBeenCalledWith(1);

      expect(aiService.streamDescription).toHaveBeenCalledWith({
        name: 'Doro Wat',
      });

      expect(client.emit).toHaveBeenNthCalledWith(1, 'dish.description.chunk', {
        dishId: 1,
        piece: 'Doro Wat',
      });

      expect(client.emit).toHaveBeenNthCalledWith(2, 'dish.description.chunk', {
        dishId: 1,
        piece: ' is delicious',
      });

      expect(dishesService.createDescriptionSuggestion).toHaveBeenCalledWith({
        dishId: 1,
        restaurantId: 1,
        generatedByUserId: restaurantUser.id,
        suggestedDescription: 'Doro Wat is delicious',
        rawOutput: 'Doro Wat is delicious',
        model: 'fake',
        promptVersion: 'dish-description-v1',
      });

      expect(descriptionCache.get('Doro Wat', 'dish-description-v1')).toEqual({
        description: 'Doro Wat is delicious',
        model: 'fake',
        promptVersion: 'dish-description-v1',
      });

      expect(client.emit).toHaveBeenLastCalledWith('dish.description.done', {
        dishId: 1,
      });
    });

    it('should use the cache and stream the cached description without calling AI', async () => {
      descriptionCache.set('Doro Wat', 'dish-description-v1', {
        description: 'A traditional Ethiopian chicken stew.',
        model: 'fake',
        promptVersion: 'dish-description-v1',
      });

      const client = createClient();
      client.data.user = restaurantUser;

      await gateway.draftDishDescription(client, { dishId: 1 });

      expect(aiService.streamDescription).not.toHaveBeenCalled();

      expect(client.emit).toHaveBeenNthCalledWith(1, 'dish.description.chunk', {
        dishId: 1,
        piece: 'A traditional Ethiopian chicken stew.',
      });

      expect(dishesService.createDescriptionSuggestion).toHaveBeenCalledWith({
        dishId: 1,
        restaurantId: 1,
        generatedByUserId: restaurantUser.id,
        suggestedDescription: 'A traditional Ethiopian chicken stew.',
        rawOutput: 'A traditional Ethiopian chicken stew.',
        model: 'fake',
        promptVersion: 'dish-description-v1',
      });

      expect(client.emit).toHaveBeenLastCalledWith('dish.description.done', {
        dishId: 1,
      });
    });

    it('should reject an unauthenticated client', async () => {
      const client = createClient();

      await expect(
        gateway.draftDishDescription(client, { dishId: 1 }),
      ).rejects.toThrow('Unauthorized');

      expect(dishesService.findOne).not.toHaveBeenCalled();
      expect(aiService.streamDescription).not.toHaveBeenCalled();
    });

    it('should reject a customer account', async () => {
      const client = createClient();
      client.data.user = customer;

      await expect(
        gateway.draftDishDescription(client, { dishId: 1 }),
      ).rejects.toThrow('Forbidden');

      expect(dishesService.findOne).not.toHaveBeenCalled();
      expect(aiService.streamDescription).not.toHaveBeenCalled();
    });

    it('should reject an invalid dish ID', async () => {
      const client = createClient();
      client.data.user = restaurantUser;

      await expect(
        gateway.draftDishDescription(client, { dishId: 0 }),
      ).rejects.toThrow('Invalid dish ID');

      expect(dishesService.findOne).not.toHaveBeenCalled();
    });

    it('should reject a dish belonging to another restaurant', async () => {
      const client = createClient();
      client.data.user = restaurantUser;

      dishesService.findOne.mockReturnValue({
        ...dish,
        restaurantId: 2,
      });

      await expect(
        gateway.draftDishDescription(client, { dishId: 1 }),
      ).rejects.toThrow('Dish not found');

      expect(aiService.streamDescription).not.toHaveBeenCalled();
    });

    it('should handle a dish that does not exist', async () => {
      const client = createClient();
      client.data.user = restaurantUser;

      dishesService.findOne.mockImplementation(() => {
        throw new Error('Dish not found');
      });

      await expect(
        gateway.draftDishDescription(client, { dishId: 999 }),
      ).rejects.toThrow('Dish not found');

      expect(aiService.streamDescription).not.toHaveBeenCalled();
    });

    it('should emit an error and not cache or save when AI generation fails', async () => {
      const client = createClient();
      client.data.user = restaurantUser;

      aiService.streamDescription.mockReturnValue(failingDescriptionStream());

      await gateway.draftDishDescription(client, { dishId: 1 });

      expect(client.emit).toHaveBeenCalledWith('dish.description.chunk', {
        dishId: 1,
        piece: 'Doro Wat is ',
      });

      expect(dishesService.createDescriptionSuggestion).not.toHaveBeenCalled();

      expect(descriptionCache.get('Doro Wat', 'dish-description-v1')).toBe(
        undefined,
      );

      expect(client.emit).toHaveBeenCalledWith('dish.description.error', {
        dishId: 1,
        message: 'Unable to generate dish description',
      });

      expect(client.emit).not.toHaveBeenCalledWith(
        'dish.description.done',
        expect.anything(),
      );
    });

    it('should emit an error and not cache when saving the suggestion fails', async () => {
      const client = createClient();
      client.data.user = restaurantUser;

      dishesService.createDescriptionSuggestion.mockImplementation(() => {
        throw new Error('Unable to save suggestion');
      });

      await gateway.draftDishDescription(client, { dishId: 1 });

      expect(dishesService.createDescriptionSuggestion).toHaveBeenCalled();

      expect(descriptionCache.get('Doro Wat', 'dish-description-v1')).toBe(
        undefined,
      );

      expect(client.emit).toHaveBeenCalledWith('dish.description.error', {
        dishId: 1,
        message: 'Unable to generate dish description',
      });

      expect(client.emit).not.toHaveBeenCalledWith(
        'dish.description.done',
        expect.anything(),
      );
    });

    it('should reject an empty generated description without saving or caching it', async () => {
      const client = createClient();
      client.data.user = restaurantUser;

      aiService.streamDescription.mockReturnValue(
        descriptionStream(['  ', '']),
      );

      await gateway.draftDishDescription(client, { dishId: 1 });

      expect(dishesService.createDescriptionSuggestion).not.toHaveBeenCalled();

      expect(descriptionCache.get('Doro Wat', 'dish-description-v1')).toBe(
        undefined,
      );

      expect(client.emit).toHaveBeenCalledWith('dish.description.error', {
        dishId: 1,
        message: 'Unable to generate dish description',
      });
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

  describe('handleDishUpdated', () => {
    it('should broadcast a dish update only to its restaurant room', () => {
      const emit = jest.fn();
      const to = jest.fn().mockReturnValue({ emit });

      gateway.server = { to } as unknown as Server;

      const event = new DishUpdatedEvent(3, 2, 'Special Doro Wat', 30000);

      gateway.handleDishUpdated(event);

      expect(to).toHaveBeenCalledTimes(1);
      expect(to).toHaveBeenCalledWith('restaurant:2');
      expect(to).not.toHaveBeenCalledWith('restaurant:1');
      expect(emit).toHaveBeenCalledWith(DISH_UPDATED, event);
    });
  });
});
