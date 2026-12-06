import { Module } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { AiModule } from '../common/ai/ai.module';
import { SupportController } from './support.controller';
import { SupportClassificationListener } from './support-classification.listener';
import {
  InMemorySupportRepository,
  SUPPORT_REPOSITORY,
} from './support.repository';
import { SupportService } from './support.service';

@Module({
  imports: [AiModule, EventEmitterModule],
  controllers: [SupportController],
  providers: [
    SupportService,
    SupportClassificationListener,
    {
      provide: SUPPORT_REPOSITORY,
      useFactory: () => new InMemorySupportRepository(),
    },
  ],
  exports: [SupportService],
})
export class SupportModule {}
