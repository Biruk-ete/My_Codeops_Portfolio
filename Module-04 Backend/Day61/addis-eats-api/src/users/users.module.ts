import { Module } from '@nestjs/common';
import { InMemoryUserRepository, USER_REPOSITORY } from './user.repository';
import { createSeedUsers } from './seed-users';

@Module({
  providers: [
    {
      provide: USER_REPOSITORY,
      useFactory: async () =>
        new InMemoryUserRepository(await createSeedUsers()),
    },
  ],
  exports: [USER_REPOSITORY],
})
export class UsersModule {}
