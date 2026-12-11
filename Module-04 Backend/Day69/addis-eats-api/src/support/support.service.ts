import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import { randomUUID } from 'node:crypto';

import {
  SUPPORT_REPOSITORY,
  type SupportRepository,
} from './support.repository';
import type { SupportMessage } from './support.types';

@Injectable()
export class SupportService {
  private readonly logger = new Logger(SupportService.name);

  constructor(
    @Inject(SUPPORT_REPOSITORY)
    private readonly supportRepository: SupportRepository,

    @InjectQueue('support-triage')
    private readonly supportQueue: Queue,
  ) {}

  create(customerId: string, message: string): SupportMessage {
    const supportMessage: SupportMessage = {
      id: randomUUID(),
      customerId,
      message,
      status: 'PENDING',
      createdAt: new Date(),
    };

    this.supportRepository.create(supportMessage);

    void this.supportQueue
      .add(
        'classify-support-message',
        {
          messageId: supportMessage.id,
        },
        {
          jobId: `support-triage-${supportMessage.id}`,
          attempts: 5,
          backoff: {
            type: 'exponential',
            delay: 2_000,
          },
          removeOnComplete: 1_000,
          removeOnFail: false,
        },
      )
      .then(() => {
        this.logger.log(
          `Support classification queued for message ${supportMessage.id}`,
        );
      })
      .catch((error: unknown) => {
        this.logger.error(
          `Could not queue support classification for message ${supportMessage.id}`,
          error instanceof Error ? error.stack : String(error),
        );
      });

    return supportMessage;
  }

  find(id: string, customerId: string): SupportMessage {
    const message = this.supportRepository.byId(id);

    if (!message || message.customerId !== customerId) {
      throw new NotFoundException('Support message not found');
    }

    return message;
  }

  findAll(): SupportMessage[] {
    return this.supportRepository.all();
  }
}
