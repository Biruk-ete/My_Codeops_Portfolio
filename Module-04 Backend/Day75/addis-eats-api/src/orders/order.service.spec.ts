import { jest } from '@jest/globals';
import { BadRequestException } from '@nestjs/common';
import { OrderService } from './order.service';
import type { Order, OrderStatus } from './order.types';
import { ORDER_STATUSES } from './order.types';
import type { OrderRepository } from './order.repository';
import type { Dish } from '../dishes/dish.types';
import { FindOrdersQuery } from './dto/find-orders-query.dto';
import type { Restaurant } from '../restaurants/restaurant.types';
import { seedOrders } from './seed-orders';
import {
  ORDER_CREATED,
  ORDER_STATUS_CHANGED,
  OrderCreatedEvent,
  OrderStatusChangedEvent,
} from './order.events';

describe('OrderService', () => {
  let service: OrderService;

  const logger = {
    setContext: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  };

  const repository: OrderRepository = {
    byId: jest.fn<(id: number) => Order | undefined>(),
    all: jest.fn<() => Order[]>(),
    create: jest.fn<(order: Order) => void>(),
    delete: jest.fn<(id: number) => void>(),
  };

  const restaurantsService = {
    findOne: jest.fn<(id: number) => Restaurant>(),
  };

  const dishesService = {
    findOne: jest.fn<(id: number) => Dish>(),
  };

  const notificationsService = {
    orderPlaced: jest.fn<(order: Order, restaurant: Restaurant) => void>(),
  };

  const eventEmitter = {
    emit: jest.fn<
      (
        event: string,
        payload: OrderCreatedEvent | OrderStatusChangedEvent,
      ) => boolean
    >(),
  };

  const restaurant: Restaurant = {
    id: 1,
    name: 'Yod Abyssinia',
    area: 'Bole',
    isOpen: true,
  };

  const dishes: Dish[] = [
    { id: 1, restaurantId: 1, name: 'Doro Wat', priceSantim: 24000 },
    { id: 2, restaurantId: 1, name: 'Kitfo', priceSantim: 32000 },
    { id: 3, restaurantId: 2, name: 'Shiro', priceSantim: 12000 },
  ];

  const orders: Order[] = [
    {
      id: 1,
      customerId: 'user-1',
      restaurantId: 1,
      customerName: 'Abebe Kebede',
      area: 'Bole',
      status: 'pending',
      dishes: [{ name: 'Doro Wat', priceSantim: 24000 }],
      totalSantim: 24000,
    },
    {
      id: 2,
      customerId: 'user-2',
      restaurantId: 2,
      customerName: 'Almaz Tadesse',
      area: 'Kazanchis',
      status: 'preparing',
      dishes: [{ name: 'Shiro', priceSantim: 12000 }],
      totalSantim: 12000,
    },
  ];

  const allowedPairs: [OrderStatus, OrderStatus][] = [
    ['pending', 'preparing'],
    ['pending', 'cancelled'],
    ['preparing', 'on_the_way'],
    ['preparing', 'cancelled'],
    ['on_the_way', 'delivered'],
  ];

  const transitionCases: [OrderStatus, OrderStatus, boolean][] =
    ORDER_STATUSES.flatMap((from) =>
      ORDER_STATUSES.map(
        (to) =>
          [
            from,
            to,
            allowedPairs.some(
              ([allowedFrom, allowedTo]) =>
                allowedFrom === from && allowedTo === to,
            ),
          ] as [OrderStatus, OrderStatus, boolean],
      ),
    );

  beforeEach(() => {
    jest.clearAllMocks();

    service = new OrderService(
      repository,
      logger as never,
      restaurantsService as never,
      dishesService as never,
      notificationsService as never,
      eventEmitter as never,
    );
  });

  describe('create', () => {
    beforeEach(() => {
      jest.mocked(restaurantsService.findOne).mockReturnValue(restaurant);
      jest.mocked(dishesService.findOne).mockImplementation((id) => {
        const dish = dishes.find((item) => item.id === id);

        if (!dish) {
          throw new Error(`Dish with ID ${id} not found`);
        }

        return dish;
      });
    });

    it('should create an order using authoritative dish prices', () => {
      const order = service.create(
        {
          restaurantId: 1,
          customerName: 'Abebe Kebede',
          area: 'Bole',
          dishes: [{ dishId: 1 }],
        },
        'user-1',
      );

      expect(order).toMatchObject({
        customerId: 'user-1',
        restaurantId: 1,
        customerName: 'Abebe Kebede',
        area: 'Bole',
        dishes: [{ name: 'Doro Wat', priceSantim: 24000 }],
        totalSantim: 24000,
        status: 'pending',
      });

      expect(restaurantsService.findOne).toHaveBeenCalledWith(1);
      expect(dishesService.findOne).toHaveBeenCalledWith(1);
      expect(repository.create).toHaveBeenCalledWith(order);

      expect(eventEmitter.emit).toHaveBeenCalledWith(
        ORDER_CREATED,
        new OrderCreatedEvent(order),
      );

      expect(notificationsService.orderPlaced).toHaveBeenCalledWith(
        order,
        restaurant,
      );

      expect(
        jest.mocked(repository.create).mock.invocationCallOrder[0],
      ).toBeLessThan(eventEmitter.emit.mock.invocationCallOrder[0]);

      expect(eventEmitter.emit.mock.invocationCallOrder[0]).toBeLessThan(
        notificationsService.orderPlaced.mock.invocationCallOrder[0],
      );
    });

    it('should calculate the total from the stored prices of all dishes', () => {
      const order = service.create(
        {
          restaurantId: 1,
          customerName: 'Abebe Kebede',
          area: 'Bole',
          dishes: [{ dishId: 1 }, { dishId: 2 }],
        },
        'user-1',
      );

      expect(order.dishes).toEqual([
        { name: 'Doro Wat', priceSantim: 24000 },
        { name: 'Kitfo', priceSantim: 32000 },
      ]);
      expect(order.totalSantim).toBe(56000);
    });

    it('should reject a dish belonging to another restaurant', () => {
      expect(() =>
        service.create(
          {
            restaurantId: 1,
            customerName: 'Abebe Kebede',
            area: 'Bole',
            dishes: [{ dishId: 1 }, { dishId: 3 }],
          },
          'user-1',
        ),
      ).toThrow(BadRequestException);

      expect(repository.create).not.toHaveBeenCalled();
      expect(eventEmitter.emit).not.toHaveBeenCalled();
      expect(notificationsService.orderPlaced).not.toHaveBeenCalled();
    });
  });

  it('should return orders belonging to a specific area', () => {
    jest.mocked(repository.all).mockReturnValue(orders);

    expect(
      service.findByArea('Bole', new FindOrdersQuery(), {
        id: 'user-1',
        email: 'customer1@addiseats.com',
        roles: ['customer'],
      }),
    ).toEqual({
      items: [orders[0]],
      total: 1,
      limit: 20,
      offset: 0,
    });
  });

  it('should return only orders belonging to a specific restaurant', () => {
    jest.mocked(repository.all).mockReturnValue(orders);

    const result = service.findByRestaurantId(1, new FindOrdersQuery());

    expect(result.items).toEqual([orders[0]]);
    expect(result.total).toBe(1);
  });

  it('should return no orders for a restaurant with no matching orders', () => {
    jest.mocked(repository.all).mockReturnValue(orders);

    const result = service.findByRestaurantId(99, new FindOrdersQuery());

    expect(result.items).toEqual([]);
    expect(result.total).toBe(0);
  });

  describe('status transitions', () => {
    it.each(transitionCases)(
      'should handle %s -> %s (allowed: %s)',
      (from, to, allowed) => {
        const order: Order = {
          ...orders[0],
          status: from,
        };

        jest.mocked(repository.byId).mockReturnValue(order);

        if (allowed) {
          const updatedOrder = service.updateStatus(1, to);

          expect(updatedOrder.status).toBe(to);
          expect(eventEmitter.emit).toHaveBeenCalledWith(
            ORDER_STATUS_CHANGED,
            new OrderStatusChangedEvent(1, from, to),
          );
        } else {
          expect(() => service.updateStatus(1, to)).toThrow(
            `Cannot transition order from ${from} to ${to}`,
          );

          expect(order.status).toBe(from);
          expect(eventEmitter.emit).not.toHaveBeenCalled();
        }
      },
    );
  });

  it('should return only the authenticated customer orders', () => {
    jest.mocked(repository.all).mockReturnValue(orders);

    const result = service.findAll(new FindOrdersQuery(), {
      id: 'user-1',
      email: 'customer1@addiseats.com',
      roles: ['customer'],
    });

    expect(result.items).toEqual([orders[0]]);
    expect(result.total).toBe(1);
  });

  it('should return exactly seven seeded orders for the first customer', () => {
    jest.mocked(repository.all).mockReturnValue([...seedOrders]);

    const result = service.findAll(new FindOrdersQuery(), {
      id: 'user-1',
      email: 'customer1@addiseats.com',
      roles: ['customer'],
    });

    expect(result.items).toHaveLength(7);
    expect(result.total).toBe(7);
    expect(result.items.every((order) => order.customerId === 'user-1')).toBe(
      true,
    );
  });

  it('should return exactly six seeded orders for the second customer', () => {
    jest.mocked(repository.all).mockReturnValue([...seedOrders]);

    const result = service.findAll(new FindOrdersQuery(), {
      id: 'user-2',
      email: 'customer2@addiseats.com',
      roles: ['customer'],
    });

    expect(result.items).toHaveLength(6);
    expect(result.total).toBe(6);
    expect(result.items.every((order) => order.customerId === 'user-2')).toBe(
      true,
    );
  });

  it('should return only orders assigned to the authenticated courier', () => {
    const courierOrders: Order[] = [
      {
        ...orders[0],
        courierId: 'user-3',
        status: 'preparing',
      },
      {
        ...orders[1],
        courierId: 'user-4',
      },
    ];

    jest.mocked(repository.all).mockReturnValue(courierOrders);

    const result = service.findAll(new FindOrdersQuery(), {
      id: 'user-3',
      email: 'courier@addiseats.com',
      roles: ['courier'],
    });

    expect(result.items).toEqual([courierOrders[0]]);
    expect(result.total).toBe(1);
  });

  it('should return all orders to staff', () => {
    jest.mocked(repository.all).mockReturnValue(orders);

    const result = service.findAll(new FindOrdersQuery(), {
      id: 'user-4',
      email: 'admin@addiseats.com',
      roles: ['staff'],
    });

    expect(result.items).toHaveLength(2);
    expect(result.total).toBe(2);
  });

  it('should return only orders belonging to the authenticated restaurant', () => {
    jest.mocked(repository.all).mockReturnValue(orders);

    const result = service.findAll(new FindOrdersQuery(), {
      id: 'restaurant-user-1',
      email: 'restaurant1@addiseats.com',
      roles: ['restaurant'],
      restaurantId: 1,
    });

    expect(result.items).toEqual([orders[0]]);
    expect(result.total).toBe(1);
  });

  it('should return no orders when a restaurant user has no restaurantId', () => {
    jest.mocked(repository.all).mockReturnValue(orders);

    const result = service.findAll(new FindOrdersQuery(), {
      id: 'restaurant-user-1',
      email: 'restaurant1@addiseats.com',
      roles: ['restaurant'],
    });

    expect(result.items).toEqual([]);
    expect(result.total).toBe(0);
  });
});
