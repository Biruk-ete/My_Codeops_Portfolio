import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';

import { AiModule } from '../common/ai/ai.module';
import { SupportController } from './support.controller';
import {
  InMemorySupportRepository,
  SUPPORT_REPOSITORY,
} from './support.repository';
import { SupportService } from './support.service';
import { SupportClassificationProcessor } from './support-classification.processor';

@Module({
  imports: [
    AiModule,
    BullModule.registerQueue({
      name: 'support-triage',
    }),
  ],
  controllers: [SupportController],
  providers: [
    SupportService,
    SupportClassificationProcessor,
    {
      provide: SUPPORT_REPOSITORY,
      useFactory: () => new InMemorySupportRepository(),
    },
  ],
  exports: [SupportService],
})
export class SupportModule {}
