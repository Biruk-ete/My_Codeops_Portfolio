import { jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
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

    service = new NotificationsService(notificationsQueue as unknown as Queue);
  });

  afterEach(() => {
    jest.restoreAllMocks();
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

  it('should log when an order confirmation is successfully queued', async () => {
    const loggerSpy = jest
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);

    service.orderPlaced(order, restaurant);

    await Promise.resolve();

    expect(loggerSpy).toHaveBeenCalledWith(
      `Order confirmation queued for order ${order.id}`,
    );
  });

  it('should log when an order status notification is successfully queued', async () => {
    const loggerSpy = jest
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);

    service.orderStatusChanged(statusChangedEvent);

    await Promise.resolve();

    expect(loggerSpy).toHaveBeenCalledWith(
      'Order status notification queued for order 101',
    );
  });

  it('should log when adding an order confirmation to the queue fails', async () => {
    const error = new Error('Redis connection failed');

    notificationsQueue.add.mockRejectedValue(error);

    const loggerSpy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);

    service.orderPlaced(order, restaurant);

    await new Promise((resolve) => setImmediate(resolve));

    expect(loggerSpy).toHaveBeenCalledWith(
      `Could not queue order confirmation for order ${order.id}`,
      error.stack,
    );
  });

  it('should log when adding an order status notification to the queue fails', async () => {
    const error = new Error('Redis connection failed');

    notificationsQueue.add.mockRejectedValue(error);

    const loggerSpy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);

    service.orderStatusChanged(statusChangedEvent);

    await new Promise((resolve) => setImmediate(resolve));

    expect(loggerSpy).toHaveBeenCalledWith(
      'Could not queue order status notification for order 101',
      error.stack,
    );
  });
});
