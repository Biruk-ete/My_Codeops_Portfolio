import { jest } from '@jest/globals';

import { TriageService } from '../common/ai/triage.service';
import type { TriageResultDto } from '../common/ai/dto/triage-result.dto';
import { SupportClassificationProcessor } from './support-classification.processor';
import type { SupportRepository } from './support.repository';
import type { SupportMessage } from './support.types';

describe('SupportClassificationProcessor', () => {
  let processor: SupportClassificationProcessor;

  const classification: TriageResultDto = {
    category: 'DELIVERY_FAILURE',
    urgency: 'HIGH',
  };

  const triageService = {
    triage: jest.fn<(message: string) => Promise<TriageResultDto>>(),
  };

  const repository: SupportRepository = {
    create: jest.fn<(message: SupportMessage) => void>(),
    byId: jest.fn<(id: string) => SupportMessage | undefined>(),
    all: jest.fn<() => SupportMessage[]>(),
    updateClassification:
      jest.fn<(id: string, classification: TriageResultDto) => void>(),
    markFailed: jest.fn<(id: string) => void>(),
  };

  const logger = {
    log: jest.fn(),
    error: jest.fn(),
  };

  const supportMessage: SupportMessage = {
    id: 'message-1',
    customerId: 'customer-1',
    message: 'My food never arrived.',
    status: 'PENDING',
    createdAt: new Date(),
  };

  const createJob = (messageId: string, attemptsMade = 0, attempts = 5) =>
    ({
      name: 'classify-support-message',
      data: { messageId },
      attemptsMade,
      opts: { attempts },
    }) as never;

  beforeEach(() => {
    jest.clearAllMocks();

    jest.mocked(repository.byId).mockReturnValue(supportMessage);
    jest.mocked(triageService.triage).mockResolvedValue(classification);

    processor = new SupportClassificationProcessor(
      triageService as unknown as TriageService,
      repository,
    );

    jest.spyOn(processor['logger'], 'log').mockImplementation(() => {});
    jest.spyOn(processor['logger'], 'error').mockImplementation(() => {});
  });

  it('should classify a support message and save the result', async () => {
    await processor.process(createJob('message-1'));

    expect(repository.byId).toHaveBeenCalledWith('message-1');

    expect(triageService.triage).toHaveBeenCalledWith('My food never arrived.');

    expect(repository.updateClassification).toHaveBeenCalledWith(
      'message-1',
      classification,
    );

    expect(repository.markFailed).not.toHaveBeenCalled();
  });

  it('should rethrow an error so BullMQ can retry the job', async () => {
    const error = new Error('AI provider unavailable');

    jest.mocked(triageService.triage).mockRejectedValue(error);

    await expect(
      processor.process(createJob('message-1', 0, 5)),
    ).rejects.toThrow('AI provider unavailable');

    expect(repository.markFailed).not.toHaveBeenCalled();
    expect(repository.updateClassification).not.toHaveBeenCalled();
  });

  it('should mark the message failed after the final attempt', async () => {
    const error = new Error('AI provider unavailable');

    jest.mocked(triageService.triage).mockRejectedValue(error);

    await expect(
      processor.process(createJob('message-1', 4, 5)),
    ).rejects.toThrow('AI provider unavailable');

    expect(repository.markFailed).toHaveBeenCalledWith('message-1');
    expect(repository.updateClassification).not.toHaveBeenCalled();
  });

  it('should throw when the support message does not exist', async () => {
    jest.mocked(repository.byId).mockReturnValue(undefined);

    await expect(
      processor.process(createJob('missing-message')),
    ).rejects.toThrow('Support message missing-message not found.');

    expect(triageService.triage).not.toHaveBeenCalled();
  });

  it('should reject unsupported job names', async () => {
    const job = {
      name: 'unsupported-job',
      data: { messageId: 'message-1' },
      attemptsMade: 0,
      opts: { attempts: 5 },
    } as never;

    await expect(processor.process(job)).rejects.toThrow(
      'Unsupported support job: unsupported-job',
    );
  });
});
