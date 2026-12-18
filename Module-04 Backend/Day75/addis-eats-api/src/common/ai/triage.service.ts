
import { Inject, Injectable, RequestTimeoutException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PinoLogger } from 'nestjs-pino';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { AI_SERVICE } from './ai.types';
import type { AiService, CompletionInput, CompletionResult } from './ai.types';
import { TriageResultDto } from './dto/triage-result.dto';
import { redactPersonalInformation } from './ai-privacy';

const FALLBACK: TriageResultDto = {
  category: 'OTHER',
  urgency: 'LOW',
};

const AI_TIMEOUT_MS = 35_000;

@Injectable()
export class TriageService {
  private readonly systemPrompt: string;

  constructor(
    @Inject(AI_SERVICE) private readonly ai: AiService,
    private readonly logger: PinoLogger,
  ) {
    this.systemPrompt = readFileSync(
      join(process.cwd(), 'prompts', 'triage.system.md'),
      'utf8',
    );
  }

  async triage(text: string): Promise<TriageResultDto> {
    const sanitizedText = redactPersonalInformation(text);

    const response = await this.completeWithTimeout({
      system: this.systemPrompt,
      user: sanitizedText,
      maxTokens: 40,
      temperature: 0,
    });

    let parsed: unknown;

    try {
      parsed = JSON.parse(response.text);
    } catch {
      this.logger.warn('AI returned malformed JSON; using fallback');
      return FALLBACK;
    }

    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      Array.isArray(parsed)
    ) {
      this.logger.warn('AI returned an invalid JSON structure; using fallback');
      return FALLBACK;
    }

    const dto = plainToInstance(TriageResultDto, parsed);
    const errors = await validate(dto);

    if (errors.length > 0) {
      this.logger.warn('AI returned invalid triage values; using fallback');
      return FALLBACK;
    }

    return dto;
  }

  private async completeWithTimeout(
    input: CompletionInput,
  ): Promise<CompletionResult> {
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(new RequestTimeoutException('AI classification timed out'));
      }, AI_TIMEOUT_MS);
    });

    try {
      return await Promise.race([this.ai.complete(input), timeoutPromise]);
    } finally {
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    }
  }
}
