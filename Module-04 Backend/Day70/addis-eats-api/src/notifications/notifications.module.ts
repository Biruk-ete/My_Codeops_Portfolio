import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';

import { ConsoleMailerService } from '../common/mail/console-mailer.service';
import { MAILER_SERVICE } from '../common/mail/mailer.interface';
import { UsersModule } from '../users/users.module';
import { NotificationsService } from './notifications.service';

@Module({
  imports: [
    UsersModule,
    BullModule.registerQueue({
      name: 'notifications',
    }),
  ],
  providers: [
    NotificationsService,
    {
      provide: MAILER_SERVICE,
      useClass: ConsoleMailerService,
    },
  ],
  exports: [NotificationsService, MAILER_SERVICE],
})
export class NotificationsModule {}
