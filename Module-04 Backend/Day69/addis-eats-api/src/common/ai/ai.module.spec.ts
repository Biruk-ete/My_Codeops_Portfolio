
import { jest } from '@jest/globals';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';

import { AI_SERVICE } from './ai.types';
import { AiModule } from './ai.module';
import { FakeAiService } from './fake-ai.service';
import { GeminiAiService } from './gemini-ai.service';
import { OpenAiAiService } from './openai-ai.service';

describe('AiModule', () => {
  const logger = {} as PinoLogger;

  const providers = Reflect.getMetadata('providers', AiModule) as Array<{
    provide: symbol;
    useFactory: (
      configService: ConfigService,
      logger: PinoLogger,
    ) => FakeAiService | OpenAiAiService | GeminiAiService;
  }>;

  const aiProviderFactory = providers.find(
    (provider) => provider.provide === AI_SERVICE,
  )?.useFactory;

  if (!aiProviderFactory) {
    throw new Error('AI_SERVICE provider factory not found');
  }

  it('should select FakeAiService when AI_PROVIDER is fake', () => {
    const configService = {
      get: jest.fn().mockReturnValue('fake'),
    } as unknown as ConfigService;

    expect(aiProviderFactory(configService, logger)).toBeInstanceOf(
      FakeAiService,
    );
  });

  it('should select OpenAiAiService when AI_PROVIDER is openai', () => {
    const configService = {
      get: jest.fn().mockReturnValue('openai'),
      getOrThrow: jest.fn((key: string) => {
        if (key === 'OPENAI_API_KEY') return 'test-api-key';
        if (key === 'OPENAI_MODEL') return 'test-model';

        throw new Error(`Missing configuration: ${key}`);
      }),
    } as unknown as ConfigService;

    expect(aiProviderFactory(configService, logger)).toBeInstanceOf(
      OpenAiAiService,
    );
  });

  it('should select GeminiAiService when AI_PROVIDER is gemini', () => {
    const configService = {
      get: jest.fn().mockReturnValue('gemini'),
      getOrThrow: jest.fn((key: string) => {
        if (key === 'GEMINI_API_KEY') return 'test-api-key';
        if (key === 'GEMINI_MODEL') return 'test-model';

        throw new Error(`Missing configuration: ${key}`);
      }),
    } as unknown as ConfigService;

    expect(aiProviderFactory(configService, logger)).toBeInstanceOf(
      GeminiAiService,
    );
  });

  it('should reject an invalid AI_PROVIDER value', () => {
    const configService = {
      get: jest.fn().mockReturnValue('invalid'),
    } as unknown as ConfigService;

    expect(() => aiProviderFactory(configService, logger)).toThrow(
      'Invalid AI_PROVIDER "invalid". Expected "fake", "openai", or "gemini".',
    );
  });
});
