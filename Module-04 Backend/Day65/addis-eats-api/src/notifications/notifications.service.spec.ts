import { jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import type { MailerService } from '../common/mail/mailer.interface';
import type { User } from '../users/user.types';
import type { Order } from '../orders/order.types';
import type { Restaurant } from '../restaurants/restaurant.types';
import type { UserRepository } from '../users/user.repository';

describe('NotificationsService', () => {
  let service: NotificationsService;

  const mailer = {
    send: jest.fn<MailerService['send']>(),
  };

  const customer: User = {
    id: 'user-1',
    email: 'customer1@addiseats.com',
    passwordHash: 'test-hash',
    roles: ['customer'],
    refreshTokenHash: null,
  };

  const users: UserRepository = {
    findById: jest.fn<(id: string) => User | undefined>(),
    findByEmail: jest.fn<(email: string) => User | undefined>(),
    create: jest.fn<(user: User) => void>(),
    update: jest.fn<(user: User) => void>(),
  };

  const order: Order = {
    id: 1001,
    customerId: 'user-1',
    restaurantId: 1,
    customerName: 'Abebe Kebede',
    area: 'Bole',
    status: 'pending',
    dishes: [{ name: 'Doro Wat', priceSantim: 24000 }],
    totalSantim: 24000,
  };

  const restaurant: Restaurant = {
    id: 1,
    name: 'Yod Abyssinia',
    area: 'Bole',
    isOpen: true,
  };

  beforeEach(() => {
    jest.clearAllMocks();

    mailer.send.mockResolvedValue(undefined);
    jest.mocked(users.findById).mockReturnValue(customer);

    service = new NotificationsService(mailer, users);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should send the confirmation to the order customer email', () => {
    service.orderPlaced(order, restaurant);

    expect(users.findById).toHaveBeenCalledWith('user-1');

    expect(mailer.send).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'customer1@addiseats.com',
        subject: expect.stringContaining('Yod Abyssinia'),
        idempotencyKey: 'order-confirmed:1001',
      }),
    );
  });

  it('should send only one email when orderPlaced is called twice', () => {
    service.orderPlaced(order, restaurant);
    service.orderPlaced(order, restaurant);

    expect(mailer.send).toHaveBeenCalledTimes(1);
  });

  it('should not send an email when the customer cannot be found', () => {
    jest.mocked(users.findById).mockReturnValue(undefined);

    service.orderPlaced(order, restaurant);

    expect(mailer.send).not.toHaveBeenCalled();
  });

  it('should allow another attempt when sending the email fails', async () => {
    const loggerError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);

    mailer.send.mockRejectedValueOnce(new Error('Mail server unavailable'));

    service.orderPlaced(order, restaurant);

    // Wait for the rejected email promise and its catch handler.
    await Promise.resolve();

    expect(loggerError).toHaveBeenCalled();

    // The failed attempt should allow another attempt.
    service.orderPlaced(order, restaurant);

    expect(mailer.send).toHaveBeenCalledTimes(2);
  });
});
