import { Inject, Injectable, Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { performance } from 'node:perf_hooks';

import { TriageService } from '../common/ai/triage.service';
import {
  SUPPORT_REPOSITORY,
  type SupportRepository,
} from './support.repository';

interface SupportTriageJob {
  messageId: string;
}

@Injectable()
@Processor('support-triage')
export class SupportClassificationProcessor extends WorkerHost {
  private readonly logger = new Logger(SupportClassificationProcessor.name);

  constructor(
    private readonly triageService: TriageService,

    @Inject(SUPPORT_REPOSITORY)
    private readonly supportRepository: SupportRepository,
  ) {
    super();
  }

  async process(job: Job<SupportTriageJob>): Promise<void> {
    const start = performance.now();
    const attempt = job.attemptsMade + 1;
    const jobId = job.id ?? 'unknown';

    try {
      if (job.name !== 'classify-support-message') {
        throw new Error(`Unsupported support job: ${job.name}`);
      }

      const { messageId } = job.data;
      const supportMessage = this.supportRepository.byId(messageId);

      if (!supportMessage) {
        throw new Error(`Support message ${messageId} not found.`);
      }

      const classification = await this.triageService.triage(
        supportMessage.message,
      );

      this.supportRepository.updateClassification(messageId, classification);

      const durationMs = Number((performance.now() - start).toFixed(2));

      this.logger.log(
        `Support job completed. Job ID: ${jobId}. Name: ${job.name}. Attempt: ${attempt}. Duration: ${durationMs}ms.`,
      );
    } catch (error) {
      const durationMs = Number((performance.now() - start).toFixed(2));
      const finalAttempt = attempt >= (job.opts.attempts ?? 1);

      if (job.name === 'classify-support-message' && finalAttempt) {
        this.supportRepository.markFailed(job.data.messageId);
      }

      this.logger.error(
        `Support job failed. Job ID: ${jobId}. Name: ${job.name}. Attempt: ${attempt}. Duration: ${durationMs}ms.`,
        error instanceof Error ? error.stack : String(error),
      );

      throw error;
    }
  }
}
