import { Module } from '@nestjs/common';
import { LocalStorageService } from './local-storage.service';
import { ImageProcessingService } from './image-processing.service';
import { ImageUploadService } from './image-upload.service';
import { STORAGE_SERVICE } from './storage.types';

@Module({
  providers: [
    LocalStorageService,
    ImageProcessingService,
    ImageUploadService,
    {
      provide: STORAGE_SERVICE,
      useExisting: LocalStorageService,
    },
  ],
  exports: [STORAGE_SERVICE, ImageProcessingService, ImageUploadService],
})
export class StorageModule {}
