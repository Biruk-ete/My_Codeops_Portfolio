import * as argon2 from 'argon2';
import { User } from './user.types';

export async function createSeedUsers(): Promise<User[]> {
  const users = [
    {
      id: 'user-1',
      email: 'customer1@addiseats.com',
      password: 'Customer@1',
      roles: ['customer'],
    },
    {
      id: 'user-2',
      email: 'customer2@addiseats.com',
      password: 'Customer@2',
      roles: ['customer'],
    },
    {
      id: 'user-3',
      email: 'courier@addiseats.com',
      password: 'Courier@123',
      roles: ['courier'],
    },
    {
      id: 'user-4',
      email: 'admin@addiseats.com',
      password: 'Admin@123',
      roles: ['staff'],
    },
    {
      id: 'user-5',
      email: 'restaurant@addiseats.com',
      password: 'Restaurant@123',
      roles: ['restaurant'],
      restaurantId: 1,
    },
  ] as const;

  return Promise.all(
    users.map(async (user) => ({
      id: user.id,
      email: user.email,
      passwordHash: await argon2.hash(user.password, {
        type: argon2.argon2id,
      }),
      roles: [...user.roles],
      refreshTokenHash: null,
      ...('restaurantId' in user ? { restaurantId: user.restaurantId } : {}),
    })),
  );
}
