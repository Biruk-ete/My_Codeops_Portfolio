export type DishDescriptionStatus =
  'PENDING' | 'APPROVED' | 'REJECTED' | 'SUPERSEDED';

export interface DishDescriptionSuggestion {
  readonly id: number;
  readonly dishId: number;
  readonly restaurantId: number;
  readonly generatedByUserId: string;
  readonly suggestedDescription: string;
  readonly rawOutput: string;
  readonly model: string;
  readonly promptVersion: string;
  readonly status: DishDescriptionStatus;
  readonly generatedAt: string;
  readonly reviewedAt?: string;
  readonly reviewerId?: string;
}

export interface CreateDishDescriptionSuggestion {
  dishId: number;
  restaurantId: number;
  generatedByUserId: string;
  suggestedDescription: string;
  rawOutput: string;
  model: string;
  promptVersion: string;
}

export interface ReviewDishDescriptionSuggestion {
  status: 'APPROVED' | 'REJECTED' | 'SUPERSEDED';
  reviewerId: string;
  reviewedAt: string;
}
