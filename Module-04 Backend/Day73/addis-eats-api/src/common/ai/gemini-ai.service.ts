
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenAI } from '@google/genai';
import type {
  GenerateContentParameters,
  GenerateContentResponse,
} from '@google/genai';
import { PinoLogger } from 'nestjs-pino';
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
const REQUEST_TIMEOUT_MS = 10_000;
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
export class GeminiAiService implements AiService {
  private readonly client: GoogleGenAI;
  private readonly model: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly logger: PinoLogger,
    client?: GoogleGenAI,
  ) {
    const apiKey = this.configService.getOrThrow<string>('GEMINI_API_KEY');

    this.model = this.configService.getOrThrow<string>('GEMINI_MODEL');

    this.client = client ?? new GoogleGenAI({ apiKey });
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

    const response = await this.generateContentWithRetries({
      model: this.model,
      contents: input.user,
      config: {
        systemInstruction: input.system,
        maxOutputTokens: maxTokens,
        temperature: input.temperature ?? 0,
        httpOptions: {
          timeout: REQUEST_TIMEOUT_MS,
          retryOptions: {
            attempts: 1,
          },
        },
      },
    });

    const result: CompletionResult = {
      text: response.text ?? '',
      promptTokens: response.usageMetadata?.promptTokenCount ?? 0,
      completionTokens: response.usageMetadata?.candidatesTokenCount ?? 0,
    };

    this.logger.info(
      {
        latencyMs: Date.now() - startedAt,
        promptTokens: result.promptTokens,
        completionTokens: result.completionTokens,
      },
      'Gemini completion finished',
    );

    return result;
  }

  private async generateContentWithRetries(
    input: GenerateContentParameters,
  ): Promise<GenerateContentResponse> {
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        return await this.client.models.generateContent(input);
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
          'Retrying Gemini completion after a retryable error',
        );

        await new Promise<void>((resolve) => {
          setTimeout(resolve, delayMs);
        });
      }
    }

    throw new Error('Gemini completion failed after retries');
  }

  private async generateContentStreamWithRetries(
    input: GenerateContentParameters,
  ): Promise<AsyncGenerator<GenerateContentResponse>> {
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        return await this.client.models.generateContentStream(input);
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
          'Retrying Gemini stream after a retryable error',
        );

        await new Promise<void>((resolve) => {
          setTimeout(resolve, delayMs);
        });
      }
    }

    throw new Error('Gemini stream failed after retries');
  }

  async *streamDescription(
    dish: DishDescriptionInput,
  ): AsyncGenerator<string> {
    const startedAt = Date.now();

    try {
      const stream = await this.generateContentStreamWithRetries({
        model: this.model,
        contents: `Dish name: ${dish.name}`,
        config: {
          systemInstruction: DISH_DESCRIPTION_PROMPT,
          maxOutputTokens: MAX_DESCRIPTION_TOKENS,
          temperature: 0,
          httpOptions: {
            timeout: REQUEST_TIMEOUT_MS,
            retryOptions: {
              attempts: 1,
            },
          },
        },
      });

      let finishReason: string | null = null;

      for await (const chunk of stream) {
        const reason = chunk.candidates?.[0]?.finishReason;

        if (reason) {
          finishReason = reason;
        }

        const piece = chunk.text;

        if (typeof piece === 'string' && piece.length > 0) {
          yield piece;
        }
      }

      if (finishReason !== 'STOP') {
        const reason =
          finishReason === 'MAX_TOKENS'
            ? 'token limit reached (MAX_TOKENS)'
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
        'Gemini dish description stream finished',
      );
    }
  }
}
