import { User } from './user.types';

export interface UserRepository {
  findById(id: string): User | undefined;
  findByEmail(email: string): User | undefined;
  create(user: User): void;
  update(user: User): void;
}

export class InMemoryUserRepository implements UserRepository {
  private readonly store = new Map<string, User>();

  constructor(initialUsers: User[] = []) {
    for (const user of initialUsers) {
      this.store.set(user.id, user);
    }
  }

  findById(id: string): User | undefined {
    return this.store.get(id);
  }

  findByEmail(email: string): User | undefined {
    return Array.from(this.store.values()).find((user) => user.email === email);
  }

  create(user: User): void {
    this.store.set(user.id, user);
  }

  update(user: User): void {
    this.store.set(user.id, user);
  }
}

export const USER_REPOSITORY = 'USER_REPOSITORY';
