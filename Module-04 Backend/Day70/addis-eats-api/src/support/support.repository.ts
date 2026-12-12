import type { TriageResultDto } from '../common/ai/dto/triage-result.dto';
import type { SupportMessage } from './support.types';

export interface SupportRepository {
  create(message: SupportMessage): void;
  byId(id: string): SupportMessage | undefined;
  all(): SupportMessage[];
  updateClassification(id: string, classification: TriageResultDto): void;
  markFailed(id: string): void;
}

export class InMemorySupportRepository implements SupportRepository {
  private readonly store = new Map<string, SupportMessage>();

  create(message: SupportMessage): void {
    this.store.set(message.id, message);
  }

  byId(id: string): SupportMessage | undefined {
    return this.store.get(id);
  }

  all(): SupportMessage[] {
    return Array.from(this.store.values());
  }

  updateClassification(id: string, classification: TriageResultDto): void {
    const message = this.store.get(id);

    if (!message) {
      return;
    }

    this.store.set(id, {
      ...message,
      status: 'COMPLETED',
      classification,
      classifiedAt: new Date(),
    });
  }

  markFailed(id: string): void {
    const message = this.store.get(id);

    if (!message) {
      return;
    }

    this.store.set(id, {
      ...message,
      status: 'FAILED',
    });
  }
}

export const SUPPORT_REPOSITORY = 'SUPPORT_REPOSITORY';
