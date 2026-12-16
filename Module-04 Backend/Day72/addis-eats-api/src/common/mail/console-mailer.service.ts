import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { mkdir, writeFile } from 'node:fs/promises';
import type { MailerService, SendMailInput } from './mailer.interface';

@Injectable()
export class ConsoleMailerService implements MailerService {
  constructor(private readonly logger: PinoLogger) {}

  async send(input: SendMailInput): Promise<void> {
    this.logger.info(
      {
        to: this.mask(input.to),
        subject: input.subject,
      },
      'Confirmation email generated',
    );

    await mkdir('./tmp/mail', { recursive: true });

    await writeFile(`./tmp/mail/${Date.now()}.html`, input.html, 'utf8');
  }

  private mask(email: string): string {
    const [local, domain] = email.split('@');

    if (!local || !domain) {
      return '***';
    }

    return `${local[0]}***@${domain}`;
  }
}
