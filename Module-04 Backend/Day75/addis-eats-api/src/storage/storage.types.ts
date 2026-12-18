export interface StorageService {
  save(key: string, buffer: Buffer): Promise<void>;
  delete(key: string): Promise<void>;
  getPath(key: string): string;
  listFiles(): Promise<string[]>;
  getLastModified(key: string): Promise<Date | undefined>;
}

export const STORAGE_SERVICE = Symbol('STORAGE_SERVICE');
