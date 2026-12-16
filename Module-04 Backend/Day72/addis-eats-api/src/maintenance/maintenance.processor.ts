import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { performance } from 'node:perf_hooks';

import {
  DISH_REPOSITORY,
  type DishRepository,
} from '../dishes/dish.repository';
import {
  RESTAURANT_REPOSITORY,
  type RestaurantRepository,
} from '../restaurants/restaurant.repository';
import { STORAGE_SERVICE } from '../storage/storage.types';
import type { StorageService } from '../storage/storage.types';

interface OrphanSweepJob {
  requestedAt: string;
}

interface OrphanSweepResult {
  scanned: number;
  candidates: number;
  deleted: number;
  dryRun: boolean;
}

const GRACE_PERIOD_MS = 24 * 60 * 60 * 1_000;

const GENERATED_IMAGE_PATTERN =
  /^(restaurants|dishes)\/\d+\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}(?:\.thumb)?\.webp$/i;

@Injectable()
@Processor('maintenance')
export class MaintenanceProcessor extends WorkerHost {
  private readonly logger = new Logger(MaintenanceProcessor.name);

  constructor(
    private readonly configService: ConfigService,

    @Inject(STORAGE_SERVICE)
    private readonly storageService: StorageService,

    @Inject(RESTAURANT_REPOSITORY)
    private readonly restaurantRepository: RestaurantRepository,

    @Inject(DISH_REPOSITORY)
    private readonly dishRepository: DishRepository,
  ) {
    super();
  }

  async process(job: Job<OrphanSweepJob>): Promise<OrphanSweepResult> {
    const start = performance.now();
    const attempt = job.attemptsMade + 1;
    const jobId = job.id ?? 'unknown';

    try {
      if (job.name !== 'orphan-image-sweep') {
        throw new Error(`Unsupported maintenance job: ${job.name}`);
      }

      const dryRun =
        this.configService.get<string>('ORPHAN_CLEANUP_ENABLED') !== 'true';

      this.logger.log(
        `Starting maintenance job. Job ID: ${jobId}. Name: ${job.name}. Attempt: ${attempt}. Mode: ${dryRun ? 'DRY RUN' : 'DELETE'}.`,
      );

      const referencedKeys = new Set<string>();

      for (const restaurant of this.restaurantRepository.all()) {
        if (restaurant.imageKey) {
          referencedKeys.add(restaurant.imageKey);
        }

        if (restaurant.thumbnailKey) {
          referencedKeys.add(restaurant.thumbnailKey);
        }
      }

      for (const dish of this.dishRepository.all()) {
        if (dish.imageKey) {
          referencedKeys.add(dish.imageKey);
        }

        if (dish.thumbnailKey) {
          referencedKeys.add(dish.thumbnailKey);
        }
      }

      const files = await this.storageService.listFiles();

      let candidates = 0;
      let deleted = 0;

      for (const file of files) {
        if (!GENERATED_IMAGE_PATTERN.test(file)) {
          continue;
        }

        if (referencedKeys.has(file)) {
          continue;
        }

        const lastModified = await this.storageService.getLastModified(file);

        if (!lastModified) {
          continue;
        }

        const fileAge = Date.now() - lastModified.getTime();

        if (fileAge < GRACE_PERIOD_MS) {
          continue;
        }

        candidates++;

        if (dryRun) {
          this.logger.warn(`Orphan image candidate (not deleted): ${file}`);
          continue;
        }

        await this.storageService.delete(file);
        deleted++;

        this.logger.warn(`Deleted orphan image: ${file}`);
      }

      const durationMs = Number((performance.now() - start).toFixed(2));

      const result: OrphanSweepResult = {
        scanned: files.length,
        candidates,
        deleted,
        dryRun,
      };

      this.logger.log(
        `Maintenance job completed. Job ID: ${jobId}. Name: ${job.name}. Attempt: ${attempt}. Duration: ${durationMs}ms. Scanned: ${result.scanned}. Candidates: ${candidates}. Deleted: ${deleted}. Mode: ${dryRun ? 'DRY RUN' : 'DELETE'}.`,
      );

      return result;
    } catch (error) {
      const durationMs = Number((performance.now() - start).toFixed(2));

      this.logger.error(
        `Maintenance job failed. Job ID: ${jobId}. Name: ${job.name}. Attempt: ${attempt}. Duration: ${durationMs}ms.`,
        error instanceof Error ? error.stack : String(error),
      );

      throw error;
    }
  }
}
