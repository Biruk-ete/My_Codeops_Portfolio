import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import type { ConfigService } from '@nestjs/config';
import type { Job } from 'bullmq';

import type { DishRepository } from '../dishes/dish.repository';
import type { RestaurantRepository } from '../restaurants/restaurant.repository';
import type { StorageService } from '../storage/storage.types';
import { MaintenanceProcessor } from './maintenance.processor';

describe('MaintenanceProcessor', () => {
  let processor: MaintenanceProcessor;
  let storageService: jest.Mocked<StorageService>;
  let restaurantRepository: jest.Mocked<RestaurantRepository>;
  let dishRepository: jest.Mocked<DishRepository>;
  let configService: jest.Mocked<ConfigService>;

  const oldDate = new Date(Date.now() - 48 * 60 * 60 * 1_000);
  const recentDate = new Date(Date.now() - 60 * 60 * 1_000);

  const referencedImage =
    'restaurants/1/11111111-1111-4111-8111-111111111111.webp';

  const orphanImage = 'restaurants/1/22222222-2222-4222-8222-222222222222.webp';

  const recentImage = 'dishes/1/33333333-3333-4333-8333-333333333333.webp';

  const createJob = (): Job<{ requestedAt: string }> =>
    ({
      id: 'sweep:2026-12-13',
      name: 'orphan-image-sweep',
      data: {
        requestedAt: new Date().toISOString(),
      },
      attemptsMade: 0,
      opts: {
        attempts: 3,
      },
    }) as Job<{ requestedAt: string }>;

  beforeEach(() => {
    storageService = {
      save: jest.fn<StorageService['save']>(),
      delete: jest.fn<StorageService['delete']>().mockResolvedValue(undefined),
      getPath: jest.fn<StorageService['getPath']>(),
      listFiles: jest
        .fn<StorageService['listFiles']>()
        .mockResolvedValue([
          referencedImage,
          orphanImage,
          recentImage,
          'other-folder/unrelated.txt',
        ]),
      getLastModified: jest
        .fn<StorageService['getLastModified']>()
        .mockImplementation(async (key: string) => {
          if (key === recentImage) {
            return recentDate;
          }

          return oldDate;
        }),
    };

    restaurantRepository = {
      all: jest.fn<RestaurantRepository['all']>().mockReturnValue([
        {
          id: 1,
          name: 'Test Restaurant',
          area: 'Bole',
          isOpen: true,
          imageKey: referencedImage,
        },
      ]),
      byId: jest.fn<RestaurantRepository['byId']>(),
      save: jest.fn<RestaurantRepository['save']>(),
    };

    dishRepository = {
      all: jest.fn<DishRepository['all']>().mockReturnValue([]),
      byId: jest.fn<DishRepository['byId']>(),
      byRestaurantId: jest.fn<DishRepository['byRestaurantId']>(),
      save: jest.fn<DishRepository['save']>(),
      delete: jest.fn<DishRepository['delete']>(),
    };

    configService = {
      get: jest.fn().mockReturnValue('false'),
    } as unknown as jest.Mocked<ConfigService>;

    processor = new MaintenanceProcessor(
      configService,
      storageService,
      restaurantRepository,
      dishRepository,
    );
  });

  it('should preserve referenced images and only report old orphan images in dry-run mode', async () => {
    const result = await processor.process(createJob());

    expect(result).toEqual({
      scanned: 4,
      candidates: 1,
      deleted: 0,
      dryRun: true,
    });

    expect(storageService.delete).not.toHaveBeenCalled();

    expect(storageService.getLastModified).toHaveBeenCalledWith(orphanImage);
  });

  it('should delete old orphan images when cleanup is explicitly enabled', async () => {
    configService.get.mockReturnValue('true');

    const result = await processor.process(createJob());

    expect(result).toEqual({
      scanned: 4,
      candidates: 1,
      deleted: 1,
      dryRun: false,
    });

    expect(storageService.delete).toHaveBeenCalledTimes(1);

    expect(storageService.delete).toHaveBeenCalledWith(orphanImage);
  });

  it('should preserve images referenced by dishes', async () => {
    dishRepository.all.mockReturnValue([
      {
        id: 1,
        restaurantId: 1,
        name: 'Test Dish',
        priceSantim: 1000,
        imageKey: orphanImage,
      },
    ]);

    const result = await processor.process(createJob());

    expect(result.candidates).toBe(0);
    expect(storageService.delete).not.toHaveBeenCalled();
  });

  it('should ignore files that are younger than 24 hours', async () => {
    storageService.listFiles.mockResolvedValue([recentImage]);

    const result = await processor.process(createJob());

    expect(result.candidates).toBe(0);
    expect(storageService.delete).not.toHaveBeenCalled();
  });

  it('should ignore files that are not generated restaurant or dish images', async () => {
    storageService.listFiles.mockResolvedValue([
      'documents/report.pdf',
      'restaurants/1/profile.png',
      'dishes/1/photo.jpg',
    ]);

    const result = await processor.process(createJob());

    expect(result.candidates).toBe(0);
    expect(storageService.getLastModified).not.toHaveBeenCalled();
  });

  it('should throw when storage listing fails so BullMQ can retry', async () => {
    storageService.listFiles.mockRejectedValue(
      new Error('Storage unavailable'),
    );

    await expect(processor.process(createJob())).rejects.toThrow(
      'Storage unavailable',
    );
  });

  it('should reject unsupported job names', async () => {
    const job = {
      ...createJob(),
      name: 'unsupported-job',
    } as Job<{ requestedAt: string }>;

    await expect(processor.process(job)).rejects.toThrow(
      'Unsupported maintenance job',
    );
  });
});
