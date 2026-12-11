import type { TriageResultDto } from '../common/ai/dto/triage-result.dto';
import { InMemorySupportRepository } from './support.repository';
import type { SupportMessage } from './support.types';

describe('InMemorySupportRepository', () => {
  let repository: InMemorySupportRepository;

  const message: SupportMessage = {
    id: 'message-1',
    customerId: 'customer-1',
    message: 'My food never arrived.',
    status: 'PENDING',
    createdAt: new Date(),
  };

  beforeEach(() => {
    repository = new InMemorySupportRepository();
    repository.create(message);
  });

  it('should create and retrieve a support message', () => {
    const newMessage: SupportMessage = {
      ...message,
      id: 'message-2',
    };

    repository.create(newMessage);

    expect(repository.byId('message-2')).toEqual(newMessage);
  });

  it('should return all support messages', () => {
    expect(repository.all()).toEqual([message]);
  });

  it('should update a message with its classification', () => {
    const classification: TriageResultDto = {
      category: 'DELIVERY_FAILURE',
      urgency: 'HIGH',
    };

    repository.updateClassification('message-1', classification);

    expect(repository.byId('message-1')).toMatchObject({
      status: 'COMPLETED',
      classification,
    });

    expect(repository.byId('message-1')?.classifiedAt).toBeInstanceOf(Date);
  });

  it('should mark a message as failed', () => {
    repository.markFailed('message-1');

    expect(repository.byId('message-1')?.status).toBe('FAILED');
  });

  it('should do nothing when updating a nonexistent message', () => {
    const classification: TriageResultDto = {
      category: 'OTHER',
      urgency: 'LOW',
    };

    repository.updateClassification('unknown-id', classification);

    expect(repository.all()).toEqual([message]);
  });

  it('should do nothing when marking a nonexistent message as failed', () => {
    repository.markFailed('unknown-id');

    expect(repository.all()).toEqual([message]);
  });
});
