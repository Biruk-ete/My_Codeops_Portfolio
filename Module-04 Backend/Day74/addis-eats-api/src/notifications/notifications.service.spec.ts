import { jest } from '@jest/globals';
import type { PinoLogger } from 'nestjs-pino';
import type { Queue } from 'bullmq';

import { NotificationsService } from './notifications.service';
import type { OrderStatusChangedEvent } from '../orders/order.events';
import type { Order } from '../orders/order.types';
import type { Restaurant } from '../restaurants/restaurant.types';

describe('NotificationsService', () => {
  let service: NotificationsService;

  const notificationsQueue = {
    add: jest.fn<Queue['add']>(),
  };

  const loggerMock = {
    setContext: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  };

  const order: Order = {
    id: 101,
    customerId: 'customer-1',
    restaurantId: 1,
    customerName: 'Test Customer',
    area: 'Bole',
    status: 'pending',
    dishes: [{ name: 'Burger', priceSantim: 15000 }],
    totalSantim: 15000,
  };

  const restaurant = {
    id: 1,
    name: 'Test Restaurant',
  } as Restaurant;

  const statusChangedEvent: OrderStatusChangedEvent = {
    orderId: 101,
    previousStatus: 'pending',
    status: 'preparing',
  };

  beforeEach(() => {
    jest.clearAllMocks();

    notificationsQueue.add.mockResolvedValue({} as never);

    service = new NotificationsService(
      notificationsQueue as unknown as Queue,
      loggerMock as unknown as PinoLogger,
    );
  });

  it('should queue an order confirmation with the correct settings', () => {
    service.orderPlaced(order, restaurant);

    expect(notificationsQueue.add).toHaveBeenCalledWith(
      'order-confirmation',
      {
        orderId: order.id,
      },
      {
        jobId: `order-confirmed-${order.id}`,
        attempts: 5,
        backoff: {
          type: 'exponential',
          delay: 2_000,
        },
        removeOnComplete: 1_000,
        removeOnFail: false,
      },
    );
  });

  it('should include the request ID in an order confirmation job', () => {
    service.orderPlaced(order, restaurant, 'request-123');

    expect(notificationsQueue.add).toHaveBeenCalledWith(
      'order-confirmation',
      {
        orderId: order.id,
        requestId: 'request-123',
      },
      expect.any(Object),
    );
  });

  it('should queue an order status notification with the correct settings', () => {
    service.orderStatusChanged(statusChangedEvent);

    expect(notificationsQueue.add).toHaveBeenCalledWith(
      'order-status-changed',
      {
        orderId: 101,
        previousStatus: 'pending',
        status: 'preparing',
      },
      {
        jobId: 'order-status-101-preparing',
        attempts: 5,
        backoff: {
          type: 'exponential',
          delay: 2_000,
        },
        removeOnComplete: 1_000,
        removeOnFail: false,
      },
    );
  });

  it('should include the request ID in an order status job', () => {
    service.orderStatusChanged({
      ...statusChangedEvent,
      requestId: 'request-456',
    });

    expect(notificationsQueue.add).toHaveBeenCalledWith(
      'order-status-changed',
      {
        orderId: 101,
        previousStatus: 'pending',
        status: 'preparing',
        requestId: 'request-456',
      },
      expect.any(Object),
    );
  });

  it('should log structured data when an order confirmation is queued', async () => {
    service.orderPlaced(order, restaurant, 'request-123');

    await Promise.resolve();

    expect(loggerMock.info).toHaveBeenCalledWith(
      {
        orderId: order.id,
        requestId: 'request-123',
      },
      'Order confirmation queued',
    );
  });

  it('should log structured data when an order status notification is queued', async () => {
    service.orderStatusChanged({
      ...statusChangedEvent,
      requestId: 'request-456',
    });

    await Promise.resolve();

    expect(loggerMock.info).toHaveBeenCalledWith(
      {
        orderId: 101,
        previousStatus: 'pending',
        status: 'preparing',
        requestId: 'request-456',
      },
      'Order status notification queued',
    );
  });

  it('should log when adding an order confirmation to the queue fails', async () => {
    const error = new Error('Redis connection failed');

    notificationsQueue.add.mockRejectedValue(error);

    service.orderPlaced(order, restaurant, 'request-123');

    await new Promise((resolve) => setImmediate(resolve));

    expect(loggerMock.error).toHaveBeenCalledWith(
      {
        orderId: order.id,
        requestId: 'request-123',
        err: error,
      },
      'Could not queue order confirmation',
    );
  });

  it('should log when adding an order status notification to the queue fails', async () => {
    const error = new Error('Redis connection failed');

    notificationsQueue.add.mockRejectedValue(error);

    service.orderStatusChanged({
      ...statusChangedEvent,
      requestId: 'request-456',
    });

    await new Promise((resolve) => setImmediate(resolve));

    expect(loggerMock.error).toHaveBeenCalledWith(
      {
        orderId: 101,
        previousStatus: 'pending',
        status: 'preparing',
        requestId: 'request-456',
        err: error,
      },
      'Could not queue order status notification',
    );
  });
});
