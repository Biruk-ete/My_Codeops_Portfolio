export const SUPPORT_MESSAGE_RECEIVED = 'support.message_received';

export class SupportMessageReceivedEvent {
  constructor(
    public readonly messageId: string,
    public readonly message: string,
  ) {}
}
