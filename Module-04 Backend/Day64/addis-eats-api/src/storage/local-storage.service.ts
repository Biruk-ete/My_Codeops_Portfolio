import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import type { StorageService } from './storage.types';

@Injectable()
export class LocalStorageService implements StorageService {
  private readonly rootDirectory = resolve(
    process.cwd(),
    process.env.UPLOAD_DIR ?? 'uploads',
  );

  async save(key: string, buffer: Buffer): Promise<void> {
    const filePath = this.getPath(key);

    try {
      await mkdir(dirname(filePath), { recursive: true });
      await writeFile(filePath, buffer);
    } catch {
      throw new InternalServerErrorException('Failed to store uploaded file');
    }
  }

  async delete(key: string): Promise<void> {
    const filePath = this.getPath(key);

    try {
      await unlink(filePath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw new InternalServerErrorException('Failed to delete stored file');
      }
    }
  }

  getPath(key: string): string {
    const filePath = resolve(this.rootDirectory, key);
    const relativePath = relative(this.rootDirectory, filePath);

    if (isAbsolute(relativePath) || relativePath.startsWith('..')) {
      throw new InternalServerErrorException('Invalid storage key');
    }

    return filePath;
  }
}
