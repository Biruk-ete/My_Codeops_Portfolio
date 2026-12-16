import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Cron } from '@nestjs/schedule';
import type { Queue } from 'bullmq';

interface OrphanSweepJob {
  requestedAt: string;
}

@Injectable()
export class MaintenanceScheduler {
  private readonly logger = new Logger(MaintenanceScheduler.name);

  constructor(
    @InjectQueue('maintenance')
    private readonly maintenanceQueue: Queue,
  ) {}

  @Cron('0 3 * * 0', {
    timeZone: 'Africa/Addis_Ababa',
  })
  async scheduleWeeklyOrphanSweep(): Promise<void> {
    const dateParts = new Intl.DateTimeFormat('en', {
      timeZone: 'Africa/Addis_Ababa',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());

    const date = [
      dateParts.find((part) => part.type === 'year')?.value,
      dateParts.find((part) => part.type === 'month')?.value,
      dateParts.find((part) => part.type === 'day')?.value,
    ].join('-');

    // BullMQ custom job IDs cannot contain colons.
    const jobId = `sweep-${date}`;

    try {
      const existingJob = await this.maintenanceQueue.getJob(jobId);

      if (existingJob) {
        this.logger.log(
          `Orphan cleanup already scheduled for ${date}. Skipping duplicate.`,
        );
        return;
      }

      await this.maintenanceQueue.add(
        'orphan-image-sweep',
        {
          requestedAt: new Date().toISOString(),
        } satisfies OrphanSweepJob,
        {
          jobId,
          attempts: 3,
          backoff: {
            type: 'exponential',
            delay: 5_000,
          },
          removeOnComplete: 1_000,
          removeOnFail: false,
        },
      );

      this.logger.log(`Weekly orphan cleanup queued: ${jobId}`);
    } catch (error) {
      this.logger.error(
        'Failed to schedule weekly orphan cleanup.',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}
