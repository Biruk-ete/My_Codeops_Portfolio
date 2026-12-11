
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';

import { AI_SERVICE } from './ai.types';
import { FakeAiService } from './fake-ai.service';
import { GeminiAiService } from './gemini-ai.service';
import { OpenAiAiService } from './openai-ai.service';
import { TriageService } from './triage.service';

@Module({
  providers: [
    {
      provide: AI_SERVICE,
      useFactory: (configService: ConfigService, logger: PinoLogger) => {
        const provider = configService.get<string>('AI_PROVIDER', 'fake');

        if (provider === 'openai') {
          return new OpenAiAiService(configService, logger);
        }

        if (provider === 'gemini') {
          return new GeminiAiService(configService, logger);
        }

        if (provider === 'fake') {
          return new FakeAiService();
        }

        throw new Error(
          `Invalid AI_PROVIDER "${provider}". Expected "fake", "openai", or "gemini".`,
        );
      },
      inject: [ConfigService, PinoLogger],
    },
    TriageService,
  ],
  exports: [AI_SERVICE, TriageService],
})
export class AiModule {}
