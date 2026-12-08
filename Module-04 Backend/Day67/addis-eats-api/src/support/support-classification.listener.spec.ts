
import { jest } from '@jest/globals';

import { TriageService } from '../common/ai/triage.service';
import type { TriageResultDto } from '../common/ai/dto/triage-result.dto';
import { SupportMessageReceivedEvent } from './support.events';
import { SupportClassificationListener } from './support-classification.listener';
import type { SupportRepository } from './support.repository';
import type { SupportMessage } from './support.types';

describe('SupportClassificationListener', () => {
  let listener: SupportClassificationListener;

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
    info: jest.fn(),
    error: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();

    listener = new SupportClassificationListener(
      triageService as unknown as TriageService,
      repository,
      logger as never,
    );
  });

  it('should classify a support message and save the result', async () => {
    const event = new SupportMessageReceivedEvent(
      'message-1',
      'My food never arrived.',
    );

    jest.mocked(triageService.triage).mockResolvedValue(classification);

    listener.handleSupportMessage(event);

    expect(triageService.triage).toHaveBeenCalledWith(
      'My food never arrived.',
    );

    await new Promise<void>((resolve) => setImmediate(resolve));

    expect(repository.updateClassification).toHaveBeenCalledWith(
      'message-1',
      classification,
    );

    expect(repository.markFailed).not.toHaveBeenCalled();

    expect(logger.info).toHaveBeenCalledWith(
      {
        messageId: 'message-1',
        category: classification.category,
        urgency: classification.urgency,
      },
      'Support message classified successfully',
    );
  });

  it('should mark the message as failed when classification fails', async () => {
    const event = new SupportMessageReceivedEvent(
      'message-2',
      'My payment was deducted twice.',
    );

    const error = new Error('AI provider unavailable');

    jest.mocked(triageService.triage).mockRejectedValue(error);

    listener.handleSupportMessage(event);

    await new Promise<void>((resolve) => setImmediate(resolve));

    expect(repository.markFailed).toHaveBeenCalledWith('message-2');
    expect(repository.updateClassification).not.toHaveBeenCalled();

    expect(logger.error).toHaveBeenCalledWith(
      {
        err: error,
        messageId: 'message-2',
      },
      'Support message classification failed',
    );
  });

  it('should not wait for classification before returning', () => {
    const event = new SupportMessageReceivedEvent(
      'message-3',
      'My food is cold.',
    );

    jest
      .mocked(triageService.triage)
      .mockReturnValue(new Promise<TriageResultDto>(() => {}));

    const result = listener.handleSupportMessage(event);

    expect(result).toBeUndefined();
    expect(triageService.triage).toHaveBeenCalledWith('My food is cold.');
  });
});
