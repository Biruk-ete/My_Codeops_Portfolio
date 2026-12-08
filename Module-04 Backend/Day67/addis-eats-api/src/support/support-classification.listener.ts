import { Inject, Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { PinoLogger } from 'nestjs-pino';

import { TriageService } from '../common/ai/triage.service';
import {
  SUPPORT_MESSAGE_RECEIVED,
  type SupportMessageReceivedEvent,
} from './support.events';
import {
  SUPPORT_REPOSITORY,
  type SupportRepository,
} from './support.repository';

@Injectable()
export class SupportClassificationListener {
  constructor(
    private readonly triageService: TriageService,
    @Inject(SUPPORT_REPOSITORY)
    private readonly supportRepository: SupportRepository,
    private readonly logger: PinoLogger,
  ) {}

  @OnEvent(SUPPORT_MESSAGE_RECEIVED)
  handleSupportMessage(event: SupportMessageReceivedEvent): void {
    void this.classify(event);
  }

  private async classify(event: SupportMessageReceivedEvent): Promise<void> {
    try {
      const classification = await this.triageService.triage(event.message);

      this.supportRepository.updateClassification(
        event.messageId,
        classification,
      );

      this.logger.info(
        {
          messageId: event.messageId,
          category: classification.category,
          urgency: classification.urgency,
        },
        'Support message classified successfully',
      );
    } catch (error) {
      this.supportRepository.markFailed(event.messageId);

      this.logger.error(
        { err: error, messageId: event.messageId },
        'Support message classification failed',
      );
    }
  }
}
