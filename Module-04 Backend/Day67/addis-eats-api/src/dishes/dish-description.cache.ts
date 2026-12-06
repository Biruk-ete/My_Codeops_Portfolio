import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';

export interface CachedDishDescription {
  description: string;
  model: string;
  promptVersion: string;
}

@Injectable()
export class DishDescriptionCache {
  private readonly entries = new Map<string, CachedDishDescription>();

  private createKey(dishName: string, promptVersion: string): string {
    const normalizedName = dishName.trim().toLowerCase().replace(/\s+/g, ' ');

    return createHash('sha256')
      .update(`${normalizedName}:${promptVersion}`)
      .digest('hex');
  }

  get(
    dishName: string,
    promptVersion: string,
  ): CachedDishDescription | undefined {
    const key = this.createKey(dishName, promptVersion);
    return this.entries.get(key);
  }

  set(
    dishName: string,
    promptVersion: string,
    description: CachedDishDescription,
  ): void {
    const key = this.createKey(dishName, promptVersion);
    this.entries.set(key, description);
  }
}
