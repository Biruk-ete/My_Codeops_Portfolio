import { NotFoundException } from '@nestjs/common';
import { jest } from '@jest/globals';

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

  const supportQueue = {
    add: jest.fn<
      (
        name: string,
        data: { messageId: string },
        options: Record<string, unknown>,
      ) => Promise<unknown>
    >(),
  };

  beforeEach(() => {
    jest.clearAllMocks();

    supportQueue.add.mockResolvedValue({ id: 'job-1' });

    service = new SupportService(repository, supportQueue as never);
  });

  it('should save a support message and queue its classification', () => {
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

    expect(supportQueue.add).toHaveBeenCalledWith(
      'classify-support-message',
      {
        messageId: result.id,
      },
      {
        jobId: `support-triage-${result.id}`,
        attempts: 5,
        backoff: {
          type: 'exponential',
          delay: 2_000,
        },
        removeOnComplete: 1_000,
        removeOnFail: false,
      },
    );

    expect(
      jest.mocked(repository.create).mock.invocationCallOrder[0],
    ).toBeLessThan(supportQueue.add.mock.invocationCallOrder[0]);
  });

  it('should return a support message owned by the customer', () => {
    const message: SupportMessage = {
      id: 'message-1',
      customerId: 'customer-1',
      message: 'My food never arrived.',
      status: 'PENDING',
      createdAt: new Date(),
    };

    jest.mocked(repository.byId).mockReturnValue(message);

    expect(service.find('message-1', 'customer-1')).toBe(message);
    expect(repository.byId).toHaveBeenCalledWith('message-1');
  });

  it('should throw NotFoundException when the message does not exist', () => {
    jest.mocked(repository.byId).mockReturnValue(undefined);

    expect(() => service.find('missing-message', 'customer-1')).toThrow(
      NotFoundException,
    );
  });

  it('should throw NotFoundException when another customer owns the message', () => {
    const message: SupportMessage = {
      id: 'message-1',
      customerId: 'customer-2',
      message: 'My food never arrived.',
      status: 'PENDING',
      createdAt: new Date(),
    };

    jest.mocked(repository.byId).mockReturnValue(message);

    expect(() => service.find('message-1', 'customer-1')).toThrow(
      NotFoundException,
    );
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

  it('should log when queue submission fails', async () => {
    const error = new Error('Redis unavailable');
    const loggerSpy = jest.spyOn(service['logger'], 'error');

    supportQueue.add.mockRejectedValue(error);

    const result = service.create('customer-1', 'My food never arrived.');

    await new Promise<void>((resolve) => setImmediate(resolve));

    expect(repository.create).toHaveBeenCalledWith(result);
    expect(loggerSpy).toHaveBeenCalledWith(
      expect.stringContaining('Could not queue support classification'),
      error.stack,
    );
  });
});
