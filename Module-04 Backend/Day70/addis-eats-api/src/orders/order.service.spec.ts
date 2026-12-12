import { jest } from '@jest/globals';
import { OrderService } from './order.service';
import type { Order } from './order.types';
import type { OrderRepository } from './order.repository';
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
      status: 'confirmed',
      dishes: [{ name: 'Shiro', priceSantim: 12000 }],
      totalSantim: 12000,
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();

    service = new OrderService(
      repository,
      logger as never,
      restaurantsService as never,
      notificationsService as never,
      eventEmitter as never,
    );
  });

  it('should create an order and publish its event after saving', () => {
    jest.mocked(restaurantsService.findOne).mockReturnValue(restaurant);

    const order = service.create(
      {
        restaurantId: 1,
        customerName: 'Abebe Kebede',
        area: 'Bole',
        dishes: [{ name: 'Doro Wat', priceSantim: 24000 }],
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

  it('should allow a valid status transition and publish an event', () => {
    const order: Order = {
      ...orders[0],
    };

    jest.mocked(repository.byId).mockReturnValue(order);

    const updatedOrder = service.updateStatus(1, 'confirmed');

    expect(updatedOrder.status).toBe('confirmed');
    expect(eventEmitter.emit).toHaveBeenCalledWith(
      ORDER_STATUS_CHANGED,
      new OrderStatusChangedEvent(1, 'pending', 'confirmed'),
    );
  });

  it('should allow a pending order to be refused', () => {
    const order: Order = {
      ...orders[0],
    };

    jest.mocked(repository.byId).mockReturnValue(order);

    expect(service.updateStatus(1, 'refused').status).toBe('refused');
  });

  it('should reject an invalid status transition', () => {
    const order: Order = {
      ...orders[0],
    };

    jest.mocked(repository.byId).mockReturnValue(order);

    expect(() => service.updateStatus(1, 'delivered')).toThrow(
      'Cannot transition order from pending to delivered',
    );

    expect(eventEmitter.emit).not.toHaveBeenCalled();
  });

  it('should reject changing a refused order to another status', () => {
    const order: Order = {
      ...orders[0],
      status: 'refused',
    };

    jest.mocked(repository.byId).mockReturnValue(order);

    expect(() => service.updateStatus(1, 'confirmed')).toThrow(
      'Cannot transition order from refused to confirmed',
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