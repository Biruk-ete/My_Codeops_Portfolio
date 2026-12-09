export interface CompletionInput {
  system: string;
  user: string;
  maxTokens: number;
  temperature?: number;
}

export interface CompletionResult {
  text: string;
  promptTokens: number;
  completionTokens: number;
}

export interface DishDescriptionInput {
  name: string;
}

export interface DishDescriptionMetadata {
  model: string;
  promptVersion: string;
}

export interface AiService {
  complete(input: CompletionInput): Promise<CompletionResult>;
  streamDescription(dish: DishDescriptionInput): AsyncGenerator<string>;
  getDishDescriptionMetadata(): DishDescriptionMetadata;
}

export const AI_SERVICE = Symbol('AI_SERVICE');
