import { Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { randomUUID } from 'node:crypto';

import {
  SUPPORT_MESSAGE_RECEIVED,
  SupportMessageReceivedEvent,
} from './support.events';
import {
  SUPPORT_REPOSITORY,
  type SupportRepository,
} from './support.repository';
import type { SupportMessage } from './support.types';

@Injectable()
export class SupportService {
  constructor(
    @Inject(SUPPORT_REPOSITORY)
    private readonly supportRepository: SupportRepository,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  create(customerId: string, message: string): SupportMessage {
    const supportMessage: SupportMessage = {
      id: randomUUID(),
      customerId,
      message,
      status: 'PENDING',
      createdAt: new Date(),
    };

    this.supportRepository.create(supportMessage);

    this.eventEmitter.emit(
      SUPPORT_MESSAGE_RECEIVED,
      new SupportMessageReceivedEvent(
        supportMessage.id,
        supportMessage.message,
      ),
    );

    return supportMessage;
  }

  find(id: string): SupportMessage | undefined {
    return this.supportRepository.byId(id);
  }

  findAll(): SupportMessage[] {
    return this.supportRepository.all();
  }
}
