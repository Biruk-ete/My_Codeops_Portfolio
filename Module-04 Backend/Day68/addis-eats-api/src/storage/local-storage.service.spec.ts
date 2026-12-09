import { jest } from '@jest/globals';
import { InternalServerErrorException } from '@nestjs/common';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { LocalStorageService } from './local-storage.service';

describe('LocalStorageService', () => {
  let service: LocalStorageService;
  let temporaryDirectory: string;
  let originalWorkingDirectory: string;
  let originalUploadDirectory: string | undefined;

  beforeEach(async () => {
    originalWorkingDirectory = process.cwd();
    originalUploadDirectory = process.env.UPLOAD_DIR;

    temporaryDirectory = await mkdtemp(join(tmpdir(), 'addis-eats-storage-'));

    process.env.UPLOAD_DIR = 'uploads';

    process.chdir(temporaryDirectory);

    service = new LocalStorageService();
  });

  afterEach(async () => {
    process.chdir(originalWorkingDirectory);

    if (originalUploadDirectory === undefined) {
      delete process.env.UPLOAD_DIR;
    } else {
      process.env.UPLOAD_DIR = originalUploadDirectory;
    }

    await rm(temporaryDirectory, {
      recursive: true,
      force: true,
    });

    jest.restoreAllMocks();
  });

  it('should save a file inside the upload directory', async () => {
    const key = 'restaurants/1/test.webp';
    const buffer = Buffer.from('test image');

    await service.save(key, buffer);

    const savedFile = await readFile(join(temporaryDirectory, 'uploads', key));

    expect(savedFile).toEqual(buffer);
  });

  it('should create nested directories automatically', async () => {
    const key = 'dishes/1/images/test.webp';
    const buffer = Buffer.from('test image');

    await service.save(key, buffer);

    const savedFile = await readFile(join(temporaryDirectory, 'uploads', key));

    expect(savedFile).toEqual(buffer);
  });

  it('should return the resolved path for a storage key', () => {
    const result = service.getPath('restaurants/1/test.webp');

    expect(result).toBe(
      resolve(temporaryDirectory, 'uploads/restaurants/1/test.webp'),
    );
  });

  it('should reject path traversal attempts', () => {
    expect(() => service.getPath('../outside.webp')).toThrow(
      InternalServerErrorException,
    );
  });

  it('should reject absolute paths outside the upload directory', () => {
    expect(() => service.getPath('/outside.webp')).toThrow(
      InternalServerErrorException,
    );
  });

  it('should delete an existing file', async () => {
    const key = 'restaurants/1/test.webp';

    await service.save(key, Buffer.from('test image'));

    await service.delete(key);

    await expect(
      readFile(join(temporaryDirectory, 'uploads', key)),
    ).rejects.toMatchObject({
      code: 'ENOENT',
    });
  });

  it('should not fail when deleting a file that does not exist', async () => {
    await expect(
      service.delete('restaurants/1/missing.webp'),
    ).resolves.toBeUndefined();
  });

  it('should recursively list stored files using relative storage keys', async () => {
    await service.save(
      'restaurants/1/restaurant.webp',
      Buffer.from('restaurant image'),
    );

    await service.save(
      'restaurants/1/restaurant.thumb.webp',
      Buffer.from('restaurant thumbnail'),
    );

    await service.save('dishes/2/dish.webp', Buffer.from('dish image'));

    const files = await service.listFiles();

    expect(files.sort()).toEqual([
      'dishes/2/dish.webp',
      'restaurants/1/restaurant.thumb.webp',
      'restaurants/1/restaurant.webp',
    ]);
  });

  it('should return an empty array when the upload directory does not exist', async () => {
    await expect(service.listFiles()).resolves.toEqual([]);
  });

  it('should return the last modified date of an existing file', async () => {
    const key = 'restaurants/1/test.webp';

    await service.save(key, Buffer.from('test image'));

    const modifiedAt = await service.getLastModified(key);

    expect(modifiedAt).toBeDefined();
    expect(Number.isFinite(modifiedAt?.getTime())).toBe(true);
  });

  it('should return undefined when the file does not exist', async () => {
    await expect(
      service.getLastModified('restaurants/1/missing.webp'),
    ).resolves.toBeUndefined();
  });
});
