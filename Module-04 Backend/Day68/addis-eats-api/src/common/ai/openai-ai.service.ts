import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import OpenAI from 'openai';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  AiService,
  CompletionInput,
  CompletionResult,
  DishDescriptionInput,
  DishDescriptionMetadata,
} from './ai.types';

const MAX_OUTPUT_TOKENS = 100;
const MAX_DESCRIPTION_TOKENS = 200;
const MAX_RETRIES = 2;
const RETRY_BASE_DELAY_MS = 500;
const PROMPT_VERSION = 'dish-description-v1';

const PROMPT_PATHS = [
  join(process.cwd(), 'src/common/ai/prompts/dish-description-v1.txt'),
  join(process.cwd(), 'dist/common/ai/prompts/dish-description-v1.txt'),
];

const promptPath = PROMPT_PATHS.find((path) => existsSync(path));

if (!promptPath) {
  throw new Error(
    'Dish description prompt file not found in src or dist prompt directories',
  );
}

const DISH_DESCRIPTION_PROMPT = readFileSync(promptPath, 'utf8').trim();

@Injectable()
export class OpenAiAiService implements AiService {
  private readonly client: OpenAI;
  private readonly model: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly logger: PinoLogger,
    client?: OpenAI,
  ) {
    const apiKey = this.configService.getOrThrow<string>('OPENAI_API_KEY');

    this.model = this.configService.getOrThrow<string>('OPENAI_MODEL');

    this.client =
      client ??
      new OpenAI({
        apiKey,
        timeout: 10_000,
        maxRetries: 0,
      });
  }

  getDishDescriptionMetadata(): DishDescriptionMetadata {
    return {
      model: this.model,
      promptVersion: PROMPT_VERSION,
    };
  }

  async complete(input: CompletionInput): Promise<CompletionResult> {
    const startedAt = Date.now();

    const maxTokens = Math.min(
      Math.max(1, Math.floor(input.maxTokens)),
      MAX_OUTPUT_TOKENS,
    );

    const response = await this.createCompletionWithRetries({
      model: this.model,
      messages: [
        { role: 'system', content: input.system },
        { role: 'user', content: input.user },
      ],
      max_tokens: maxTokens,
      temperature: input.temperature ?? 0,
    });

    const result: CompletionResult = {
      text: response.choices[0]?.message.content ?? '',
      promptTokens: response.usage?.prompt_tokens ?? 0,
      completionTokens: response.usage?.completion_tokens ?? 0,
    };

    this.logger.info(
      {
        latencyMs: Date.now() - startedAt,
        promptTokens: result.promptTokens,
        completionTokens: result.completionTokens,
      },
      'OpenAI completion finished',
    );

    return result;
  }

  private async createCompletionWithRetries(
    input: OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming,
  ): Promise<OpenAI.Chat.Completions.ChatCompletion> {
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        return await this.client.chat.completions.create(input);
      } catch (error: unknown) {
        const status =
          typeof error === 'object' &&
          error !== null &&
          'status' in error &&
          typeof error.status === 'number'
            ? error.status
            : undefined;

        const shouldRetry =
          status === 429 ||
          (status !== undefined && status >= 500 && status <= 599);

        if (!shouldRetry || attempt === MAX_RETRIES) {
          throw error;
        }

        const delayMs = RETRY_BASE_DELAY_MS * 2 ** attempt;

        this.logger.warn(
          {
            status,
            retry: attempt + 1,
            maxRetries: MAX_RETRIES,
            delayMs,
          },
          'Retrying OpenAI completion after a retryable error',
        );

        await new Promise<void>((resolve) => {
          setTimeout(resolve, delayMs);
        });
      }
    }

    throw new Error('OpenAI completion failed after retries');
  }

  async *streamDescription(dish: DishDescriptionInput): AsyncGenerator<string> {
    const startedAt = Date.now();

    try {
      const stream = await this.client.chat.completions.create({
        model: this.model,
        messages: [
          {
            role: 'system',
            content: DISH_DESCRIPTION_PROMPT,
          },
          {
            role: 'user',
            content: `Dish name: ${dish.name}`,
          },
        ],
        stream: true,
        max_tokens: MAX_DESCRIPTION_TOKENS,
        temperature: 0,
      });

      let finishReason: string | null = null;

      for await (const chunk of stream) {
        const choice = chunk.choices[0];

        if (choice?.finish_reason) {
          finishReason = choice.finish_reason;
        }

        const piece = choice?.delta?.content;

        if (typeof piece === 'string' && piece.length > 0) {
          yield piece;
        }
      }

      if (finishReason !== 'stop') {
        const reason =
          finishReason === 'length'
            ? 'token limit reached (length)'
            : (finishReason ?? 'missing finish reason');

        throw new Error(
          `Dish description stream did not complete successfully: ${reason}`,
        );
      }
    } finally {
      this.logger.info(
        {
          latencyMs: Date.now() - startedAt,
        },
        'OpenAI dish description stream finished',
      );
    }
  }
}
