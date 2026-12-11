import {
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ImageProcessingService } from './image-processing.service';
import { STORAGE_SERVICE } from './storage.types';
import type { StorageService } from './storage.types';

export interface UploadImageOptions {
  resource: 'restaurants' | 'dishes';
  resourceId: number;
  buffer: Buffer;
  mimeType: string;
  currentImageKey?: string;
  currentThumbnailKey?: string;
  updateRecord: (
    imageKey: string,
    thumbnailKey: string,
  ) => Promise<unknown> | unknown;
}

@Injectable()
export class ImageUploadService {
  private readonly logger = new Logger(ImageUploadService.name);

  constructor(
    @Inject(STORAGE_SERVICE)
    private readonly storage: StorageService,
    private readonly imageProcessing: ImageProcessingService,
  ) {}

  async upload(options: UploadImageOptions): Promise<unknown> {
    const { fullImage, thumbnail } = await this.imageProcessing.process(
      options.buffer,
      options.mimeType,
    );

    const fileId = randomUUID();
    const directory = `${options.resource}/${options.resourceId}`;

    const imageKey = `${directory}/${fileId}.webp`;
    const thumbnailKey = `${directory}/${fileId}.thumb.webp`;

    let fullImageSaved = false;
    let thumbnailSaved = false;

    try {
      await this.storage.save(imageKey, fullImage);
      fullImageSaved = true;

      await this.storage.save(thumbnailKey, thumbnail);
      thumbnailSaved = true;

      const updatedRecord = await options.updateRecord(imageKey, thumbnailKey);

      await this.deletePreviousImages(
        options.currentImageKey,
        options.currentThumbnailKey,
      );

      return updatedRecord;
    } catch (error) {
      await this.cleanupNewImages({
        imageKey,
        thumbnailKey,
        fullImageSaved,
        thumbnailSaved,
      });

      throw error;
    }
  }

  private async deletePreviousImages(
    imageKey?: string,
    thumbnailKey?: string,
  ): Promise<void> {
    const previousKeys = [imageKey, thumbnailKey].filter((key): key is string =>
      Boolean(key),
    );

    for (const key of previousKeys) {
      try {
        await this.storage.delete(key);
      } catch (error) {
        this.logger.warn(`Could not delete previous image: ${key}`, error);
      }
    }
  }

  private async cleanupNewImages(options: {
    imageKey: string;
    thumbnailKey: string;
    fullImageSaved: boolean;
    thumbnailSaved: boolean;
  }): Promise<void> {
    const keysToDelete = [
      options.fullImageSaved ? options.imageKey : undefined,
      options.thumbnailSaved ? options.thumbnailKey : undefined,
    ].filter((key): key is string => Boolean(key));

    for (const key of keysToDelete) {
      try {
        await this.storage.delete(key);
      } catch (error) {
        this.logger.error(`Could not clean up uploaded image: ${key}`, error);
      }
    }
  }
}
