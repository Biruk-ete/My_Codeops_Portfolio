import { Module } from '@nestjs/common';
import { ConsoleMailerService } from '../common/mail/console-mailer.service';
import { MAILER_SERVICE } from '../common/mail/mailer.interface';
import { UsersModule } from '../users/users.module';
import { NotificationsService } from './notifications.service';

@Module({
  imports: [UsersModule],
  providers: [
    NotificationsService,
    {
      provide: MAILER_SERVICE,
      useClass: ConsoleMailerService,
    },
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
