import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import type { Job } from 'bullmq';
import type Redis from 'ioredis';
import type { PinoLogger } from 'nestjs-pino';

import type { MailerService } from '../../common/mail/mailer.interface';
import type { Order } from '../order.types';
import type { OrderStatusChangedEvent } from '../order.events';
import type { Restaurant } from '../../restaurants/restaurant.types';
import type { User } from '../../users/user.types';
import type { OrderRepository } from '../order.repository';
import type { RestaurantRepository } from '../../restaurants/restaurant.repository';
import type { UserRepository } from '../../users/user.repository';
import { NotificationProcessor } from './notification.processor';

describe('NotificationProcessor', () => {
  const order: Order = {
    id: 123,
    customerId: 'customer-1',
    restaurantId: 1,
    customerName: 'Test Customer',
    area: 'Bole',
    status: 'pending',
    dishes: [
      {
        name: 'Test Dish',
        priceSantim: 15000,
      },
    ],
    totalSantim: 15000,
  };

  const restaurant: Restaurant = {
    id: 1,
    name: 'Test Restaurant',
    area: 'Bole',
    isOpen: true,
  };

  const customer: User = {
    id: 'customer-1',
    email: 'customer@example.com',
    passwordHash: 'hashed-password',
    roles: ['customer'],
    refreshTokenHash: null,
  };

  const byId = jest.fn<(id: number) => Order | undefined>();
  const restaurantById = jest.fn<(id: number) => Restaurant | undefined>();
  const findUserById = jest.fn<(id: string) => User | undefined>();
  const send = jest.fn<MailerService['send']>();

  const ordersMock = {
    byId,
  } as unknown as OrderRepository;

  const restaurantsMock = {
    byId: restaurantById,
  } as unknown as RestaurantRepository;

  const usersMock = {
    findById: findUserById,
  } as unknown as UserRepository;

  const mailerMock = {
    send,
  } as MailerService;

  const redisMock = {
    set: jest.fn<(...args: (string | number)[]) => Promise<string | null>>(),
    get: jest.fn<(key: string) => Promise<string | null>>(),
    eval: jest.fn<(...args: (string | number)[]) => Promise<number>>(),
    quit: jest.fn<() => Promise<'OK'>>(),
  };

  const loggerMock = {
    setContext: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  };

  let processor: NotificationProcessor;

  beforeEach(() => {
    jest.clearAllMocks();

    byId.mockReturnValue(order);
    restaurantById.mockReturnValue(restaurant);
    findUserById.mockReturnValue(customer);
    send.mockResolvedValue(undefined);

    redisMock.set.mockResolvedValue('OK');
    redisMock.get.mockResolvedValue(null);
    redisMock.eval.mockResolvedValue(1);
    redisMock.quit.mockResolvedValue('OK');

    const configServiceMock = {
      get: jest.fn(),
    };

    processor = new NotificationProcessor(
      configServiceMock as never,
      ordersMock,
      restaurantsMock,
      usersMock,
      mailerMock,
      loggerMock as unknown as PinoLogger,
      redisMock as unknown as Redis,
    );
  });

  afterEach(async () => {
    await processor.onModuleDestroy();
  });

  function createJob(
    name = 'order-confirmation',
    data: { orderId: number; requestId?: string } | OrderStatusChangedEvent = {
      orderId: order.id,
    },
  ): Job<{ orderId: number; requestId?: string } | OrderStatusChangedEvent> {
    return {
      id: 'notification-job-123',
      name,
      data,
      attemptsMade: 0,
      opts: {
        attempts: 5,
      },
    } as Job<{ orderId: number; requestId?: string } | OrderStatusChangedEvent>;
  }

  it('should send an order confirmation email', async () => {
    await processor.process(createJob());

    expect(byId).toHaveBeenCalledWith(order.id);
    expect(findUserById).toHaveBeenCalledWith(order.customerId);
    expect(restaurantById).toHaveBeenCalledWith(order.restaurantId);

    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        to: customer.email,
        subject: expect.stringContaining(restaurant.name),
        idempotencyKey: `order-confirmed:${order.id}`,
      }),
    );

    expect(redisMock.set).toHaveBeenCalledWith(
      `notification-lock:order-confirmed:${order.id}`,
      expect.any(String),
      'EX',
      300,
      'NX',
    );

    expect(redisMock.set).toHaveBeenCalledWith(
      `notification:order-confirmed:${order.id}`,
      'sent',
    );

    expect(loggerMock.info).toHaveBeenCalledWith(
      expect.objectContaining({
        jobId: 'notification-job-123',
        jobName: 'order-confirmation',
        orderId: order.id,
        attempt: 1,
        durationMs: expect.any(Number),
      }),
      'Notification job completed',
    );
  });

  it('should carry the request ID into the confirmation worker log', async () => {
    await processor.process(
      createJob('order-confirmation', {
        orderId: order.id,
        requestId: 'request-123',
      }),
    );

    expect(loggerMock.info).toHaveBeenCalledWith(
      expect.objectContaining({
        requestId: 'request-123',
        orderId: order.id,
      }),
      'Notification job completed',
    );
  });

  it('should accept an order status notification without sending an email', async () => {
    const statusChangedEvent: OrderStatusChangedEvent = {
      orderId: order.id,
      previousStatus: 'pending',
      status: 'preparing',
    };

    await expect(
      processor.process(createJob('order-status-changed', statusChangedEvent)),
    ).resolves.toBeUndefined();

    expect(send).not.toHaveBeenCalled();
    expect(byId).not.toHaveBeenCalled();
    expect(redisMock.set).not.toHaveBeenCalled();
    expect(redisMock.get).not.toHaveBeenCalled();
    expect(redisMock.eval).not.toHaveBeenCalled();
  });

  it('should include the request ID in the status notification worker log', async () => {
    const statusChangedEvent: OrderStatusChangedEvent = {
      orderId: order.id,
      previousStatus: 'pending',
      status: 'preparing',
      requestId: 'request-456',
    };

    await processor.process(
      createJob('order-status-changed', statusChangedEvent),
    );

    expect(loggerMock.info).toHaveBeenCalledWith(
      expect.objectContaining({
        requestId: 'request-456',
        orderId: order.id,
        previousStatus: 'pending',
        status: 'preparing',
      }),
      'Order status notification accepted for future delivery',
    );
  });

  it('should skip sending when the notification was already sent', async () => {
    redisMock.get.mockResolvedValue('sent');

    await processor.process(createJob());

    expect(send).not.toHaveBeenCalled();
    expect(redisMock.eval).toHaveBeenCalled();
    expect(loggerMock.info).toHaveBeenCalledWith(
      expect.objectContaining({
        orderId: order.id,
      }),
      'Notification already sent',
    );
  });

  it('should throw when another worker holds the lock', async () => {
    redisMock.set.mockResolvedValue(null);

    await expect(processor.process(createJob())).rejects.toThrow(
      'already being processed',
    );

    expect(send).not.toHaveBeenCalled();
  });

  it('should throw when the order does not exist', async () => {
    byId.mockReturnValue(undefined);

    await expect(processor.process(createJob())).rejects.toThrow(
      'Order 123 not found',
    );

    expect(send).not.toHaveBeenCalled();
    expect(redisMock.eval).toHaveBeenCalled();
    expect(loggerMock.error).toHaveBeenCalledWith(
      expect.objectContaining({
        orderId: order.id,
        err: expect.any(Error),
        durationMs: expect.any(Number),
      }),
      'Notification job failed',
    );
  });

  it('should rethrow mailer errors so BullMQ can retry', async () => {
    send.mockRejectedValue(new Error('Mailer unavailable'));

    await expect(processor.process(createJob())).rejects.toThrow(
      'Mailer unavailable',
    );

    expect(redisMock.eval).toHaveBeenCalled();
    expect(redisMock.get).toHaveBeenCalledWith(
      'notification:order-confirmed:123',
    );
  });

  it('should reject unsupported job names', async () => {
    const job = createJob('unknown-job');

    await expect(processor.process(job)).rejects.toThrow(
      'Unsupported notification job',
    );

    expect(send).not.toHaveBeenCalled();
  });
});
