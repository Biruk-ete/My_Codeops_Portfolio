import { jest } from '@jest/globals';
import { ImageUploadService } from './image-upload.service';
import type { UploadImageOptions } from './image-upload.service';
import type { StorageService } from './storage.types';
import { ImageProcessingService } from './image-processing.service';

describe('ImageUploadService', () => {
  let service: ImageUploadService;
  let storage: jest.Mocked<StorageService>;
  let imageProcessing: jest.Mocked<ImageProcessingService>;

  const fullImage = Buffer.from('processed-full-image');
  const thumbnail = Buffer.from('processed-thumbnail');

  beforeEach(() => {
    storage = {
      save: jest
        .fn<(key: string, buffer: Buffer) => Promise<void>>()
        .mockResolvedValue(undefined),

      delete: jest
        .fn<(key: string) => Promise<void>>()
        .mockResolvedValue(undefined),

      getPath: jest.fn<(key: string) => string>().mockReturnValue(''),

      listFiles: jest.fn<() => Promise<string[]>>().mockResolvedValue([]),

      getLastModified: jest
        .fn<(key: string) => Promise<Date | undefined>>()
        .mockResolvedValue(undefined),
    };

    imageProcessing = {
      process: jest
        .fn<
          (
            buffer: Buffer,
            claimedMimeType: string,
          ) => Promise<{ fullImage: Buffer; thumbnail: Buffer }>
        >()
        .mockResolvedValue({
          fullImage,
          thumbnail,
        }),
    } as unknown as jest.Mocked<ImageProcessingService>;

    service = new ImageUploadService(storage, imageProcessing);
  });

  const createOptions = (
    overrides: Partial<UploadImageOptions> = {},
  ): UploadImageOptions => ({
    resource: 'restaurants',
    resourceId: 1,
    buffer: Buffer.from('original-image'),
    mimeType: 'image/jpeg',
    updateRecord: jest.fn<() => unknown>().mockReturnValue({
      id: 1,
      name: 'Yod Abyssinia',
    }),
    ...overrides,
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should process and save the full image and thumbnail', async () => {
    const options = createOptions();

    await service.upload(options);

    expect(imageProcessing.process).toHaveBeenCalledWith(
      options.buffer,
      options.mimeType,
    );

    expect(storage.save).toHaveBeenCalledTimes(2);

    expect(storage.save).toHaveBeenNthCalledWith(
      1,
      expect.stringMatching(/^restaurants\/1\/[0-9a-f-]+\.webp$/),
      fullImage,
    );

    expect(storage.save).toHaveBeenNthCalledWith(
      2,
      expect.stringMatching(/^restaurants\/1\/[0-9a-f-]+\.thumb\.webp$/),
      thumbnail,
    );
  });

  it('should update the record with the generated image keys', async () => {
    const updateRecord = jest
      .fn<(imageKey: string, thumbnailKey: string) => unknown>()
      .mockReturnValue({ id: 1 });

    const options = createOptions({ updateRecord });

    await service.upload(options);

    expect(updateRecord).toHaveBeenCalledTimes(1);

    const [imageKey, thumbnailKey] = updateRecord.mock.calls[0];

    expect(imageKey).toMatch(/^restaurants\/1\/[0-9a-f-]+\.webp$/);
    expect(thumbnailKey).toMatch(/^restaurants\/1\/[0-9a-f-]+\.thumb\.webp$/);
  });

  it('should delete previous images after a successful replacement', async () => {
    const options = createOptions({
      currentImageKey: 'restaurants/1/old.webp',
      currentThumbnailKey: 'restaurants/1/old.thumb.webp',
    });

    await service.upload(options);

    expect(storage.delete).toHaveBeenCalledTimes(2);

    expect(storage.delete).toHaveBeenNthCalledWith(1, 'restaurants/1/old.webp');

    expect(storage.delete).toHaveBeenNthCalledWith(
      2,
      'restaurants/1/old.thumb.webp',
    );
  });

  it('should clean up newly saved images if the record update fails', async () => {
    const updateRecord = jest
      .fn<(imageKey: string, thumbnailKey: string) => Promise<unknown>>()
      .mockRejectedValue(new Error('Update failed'));

    const options = createOptions({ updateRecord });

    await expect(service.upload(options)).rejects.toThrow('Update failed');

    expect(storage.save).toHaveBeenCalledTimes(2);
    expect(storage.delete).toHaveBeenCalledTimes(2);
  });

  it('should clean up the full image if saving the thumbnail fails', async () => {
    storage.save
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('Storage failed'));

    const options = createOptions();

    await expect(service.upload(options)).rejects.toThrow('Storage failed');

    expect(storage.delete).toHaveBeenCalledTimes(1);

    expect(storage.delete).toHaveBeenCalledWith(
      expect.stringMatching(/^restaurants\/1\/[0-9a-f-]+\.webp$/),
    );
  });

  it('should not delete previous images if the record update fails', async () => {
    const updateRecord = jest
      .fn<(imageKey: string, thumbnailKey: string) => Promise<unknown>>()
      .mockRejectedValue(new Error('Update failed'));

    const options = createOptions({
      currentImageKey: 'restaurants/1/old.webp',
      currentThumbnailKey: 'restaurants/1/old.thumb.webp',
      updateRecord,
    });

    await expect(service.upload(options)).rejects.toThrow('Update failed');

    expect(storage.delete).not.toHaveBeenCalledWith('restaurants/1/old.webp');

    expect(storage.delete).not.toHaveBeenCalledWith(
      'restaurants/1/old.thumb.webp',
    );
  });

  it('should return the updated record', async () => {
    const updatedRecord = { id: 1, imageKey: 'new-image.webp' };

    const updateRecord = jest
      .fn<(imageKey: string, thumbnailKey: string) => unknown>()
      .mockReturnValue(updatedRecord);

    const options = createOptions({ updateRecord });

    await expect(service.upload(options)).resolves.toBe(updatedRecord);
  });
});
