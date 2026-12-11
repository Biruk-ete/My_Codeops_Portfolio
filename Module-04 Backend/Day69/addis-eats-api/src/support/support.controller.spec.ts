import { jest } from '@jest/globals';

import type { AuthenticatedUser } from '../auth/auth.types';
import { SupportController } from './support.controller';
import { SupportService } from './support.service';
import type { SupportMessage } from './support.types';

describe('SupportController', () => {
  let controller: SupportController;

  const supportMessage: SupportMessage = {
    id: 'message-1',
    customerId: 'customer-1',
    message: 'My food never arrived.',
    status: 'PENDING',
    createdAt: new Date(),
  };

  const supportService = {
    create: jest.fn<(customerId: string, message: string) => SupportMessage>(),
    find: jest.fn<(id: string, customerId: string) => SupportMessage>(),
  };

  const user: AuthenticatedUser = {
    id: 'customer-1',
    email: 'customer@example.com',
    roles: ['customer'],
  };

  beforeEach(() => {
    jest.clearAllMocks();

    controller = new SupportController(
      supportService as unknown as SupportService,
    );
  });

  it('should submit a support message for the authenticated customer', () => {
    jest.mocked(supportService.create).mockReturnValue(supportMessage);

    const result = controller.create({ message: 'My food never arrived.' }, {
      user,
    } as never);

    expect(supportService.create).toHaveBeenCalledWith(
      'customer-1',
      'My food never arrived.',
    );

    expect(result).toBe(supportMessage);
    expect(result.status).toBe('PENDING');
  });

  it('should retrieve a support message for the authenticated customer', () => {
    jest.mocked(supportService.find).mockReturnValue(supportMessage);

    const result = controller.find('message-1', { user } as never);

    expect(supportService.find).toHaveBeenCalledWith('message-1', 'customer-1');

    expect(result).toBe(supportMessage);
  });
});
