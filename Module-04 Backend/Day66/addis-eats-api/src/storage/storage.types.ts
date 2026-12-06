export interface StorageService {
  save(key: string, buffer: Buffer): Promise<void>;
  delete(key: string): Promise<void>;
  getPath(key: string): string;
}

export const STORAGE_SERVICE = Symbol('STORAGE_SERVICE');
