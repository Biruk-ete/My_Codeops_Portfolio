export interface SendMailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
  idempotencyKey?: string;
}

export interface MailerService {
  send(input: SendMailInput): Promise<void>;
}

export const MAILER_SERVICE = 'MAILER_SERVICE';
