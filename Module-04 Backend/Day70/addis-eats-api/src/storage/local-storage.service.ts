import {
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mkdir, writeFile, unlink, readdir, stat } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import type { StorageService } from './storage.types';

@Injectable()
export class LocalStorageService implements StorageService {
  private readonly rootDirectory: string;

  constructor(configService: ConfigService) {
    this.rootDirectory = resolve(
      process.cwd(),
      configService.get<string>('UPLOAD_DIR', 'uploads'),
    );
  }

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

  async listFiles(): Promise<string[]> {
    const files: string[] = [];

    const walk = async (directory: string): Promise<void> => {
      const entries = await readdir(directory, { withFileTypes: true });

      for (const entry of entries) {
        const fullPath = resolve(directory, entry.name);

        if (entry.isDirectory()) {
          await walk(fullPath);
          continue;
        }

        if (entry.isFile()) {
          files.push(
            relative(this.rootDirectory, fullPath).replace(/\\/g, '/'),
          );
        }
      }
    };

    try {
      await walk(this.rootDirectory);
      return files;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return [];
      }

      throw new InternalServerErrorException('Failed to list stored files');
    }
  }

  async getLastModified(key: string): Promise<Date | undefined> {
    const filePath = this.getPath(key);

    try {
      const fileStats = await stat(filePath);
      return fileStats.mtime;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return undefined;
      }

      throw new InternalServerErrorException(
        'Failed to read stored file information',
      );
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