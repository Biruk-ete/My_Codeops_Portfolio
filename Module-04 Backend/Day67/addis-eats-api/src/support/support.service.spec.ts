import { jest } from '@jest/globals';

import {
  SUPPORT_MESSAGE_RECEIVED,
  SupportMessageReceivedEvent,
} from './support.events';
import { SupportService } from './support.service';
import type { SupportRepository } from './support.repository';
import type { SupportMessage } from './support.types';

describe('SupportService', () => {
  let service: SupportService;

  const repository: SupportRepository = {
    create: jest.fn<(message: SupportMessage) => void>(),
    byId: jest.fn<(id: string) => SupportMessage | undefined>(),
    all: jest.fn<() => SupportMessage[]>(),
    updateClassification: jest.fn(),
    markFailed: jest.fn(),
  };

  const eventEmitter = {
    emit: jest.fn<
      (event: string, payload: SupportMessageReceivedEvent) => boolean
    >(),
  };

  beforeEach(() => {
    jest.clearAllMocks();

    service = new SupportService(repository, eventEmitter as never);
  });

  it('should save a support message and publish its event', () => {
    const message = 'My food never arrived.';

    const result = service.create('customer-1', message);

    expect(result).toMatchObject({
      customerId: 'customer-1',
      message,
      status: 'PENDING',
    });

    expect(result.id).toBeDefined();
    expect(result.createdAt).toBeInstanceOf(Date);

    expect(repository.create).toHaveBeenCalledWith(result);

    expect(eventEmitter.emit).toHaveBeenCalledWith(
      SUPPORT_MESSAGE_RECEIVED,
      new SupportMessageReceivedEvent(result.id, message),
    );

    expect(
      jest.mocked(repository.create).mock.invocationCallOrder[0],
    ).toBeLessThan(eventEmitter.emit.mock.invocationCallOrder[0]);
  });

  it('should return a support message by ID', () => {
    const message: SupportMessage = {
      id: 'message-1',
      customerId: 'customer-1',
      message: 'My food never arrived.',
      status: 'PENDING',
      createdAt: new Date(),
    };

    jest.mocked(repository.byId).mockReturnValue(message);

    expect(service.find('message-1')).toBe(message);
    expect(repository.byId).toHaveBeenCalledWith('message-1');
  });

  it('should return all support messages', () => {
    const messages: SupportMessage[] = [
      {
        id: 'message-1',
        customerId: 'customer-1',
        message: 'My food never arrived.',
        status: 'PENDING',
        createdAt: new Date(),
      },
    ];

    jest.mocked(repository.all).mockReturnValue(messages);

    expect(service.findAll()).toEqual(messages);
    expect(repository.all).toHaveBeenCalled();
  });
});
