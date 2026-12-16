import type {
  CreateDishDescriptionSuggestion,
  DishDescriptionSuggestion,
  ReviewDishDescriptionSuggestion,
} from './dish-description.types';

export const DISH_DESCRIPTION_REPOSITORY = Symbol(
  'DISH_DESCRIPTION_REPOSITORY',
);

export interface DishDescriptionRepository {
  create(input: CreateDishDescriptionSuggestion): DishDescriptionSuggestion;

  byId(id: number): DishDescriptionSuggestion | undefined;

  pending(): DishDescriptionSuggestion[];

  byDishId(dishId: number): DishDescriptionSuggestion[];

  review(
    id: number,
    review: ReviewDishDescriptionSuggestion,
  ): DishDescriptionSuggestion;

  supersedePendingByDishId(dishId: number): void;

  deleteByDishId(dishId: number): void;
}

export class InMemoryDishDescriptionRepository implements DishDescriptionRepository {
  private readonly rows = new Map<number, DishDescriptionSuggestion>();
  private nextId = 1;

  create(input: CreateDishDescriptionSuggestion): DishDescriptionSuggestion {
    const suggestion: DishDescriptionSuggestion = {
      id: this.nextId++,
      ...input,
      status: 'PENDING',
      generatedAt: new Date().toISOString(),
    };

    this.rows.set(suggestion.id, suggestion);

    return suggestion;
  }

  byId(id: number): DishDescriptionSuggestion | undefined {
    return this.rows.get(id);
  }

  pending(): DishDescriptionSuggestion[] {
    return [...this.rows.values()].filter(
      (suggestion) => suggestion.status === 'PENDING',
    );
  }

  byDishId(dishId: number): DishDescriptionSuggestion[] {
    return [...this.rows.values()].filter(
      (suggestion) => suggestion.dishId === dishId,
    );
  }

  review(
    id: number,
    review: ReviewDishDescriptionSuggestion,
  ): DishDescriptionSuggestion {
    const suggestion = this.byId(id);

    if (!suggestion) {
      throw new Error(`Dish description suggestion ${id} not found`);
    }

    const reviewedSuggestion: DishDescriptionSuggestion = {
      ...suggestion,
      ...review,
    };

    this.rows.set(id, reviewedSuggestion);

    return reviewedSuggestion;
  }

  supersedePendingByDishId(dishId: number): void {
    for (const [id, suggestion] of this.rows.entries()) {
      if (suggestion.dishId === dishId && suggestion.status === 'PENDING') {
        this.rows.set(id, {
          ...suggestion,
          status: 'SUPERSEDED',
          reviewedAt: new Date().toISOString(),
        });
      }
    }
  }

  deleteByDishId(dishId: number): void {
    for (const [id, suggestion] of this.rows.entries()) {
      if (suggestion.dishId === dishId) {
        this.rows.delete(id);
      }
    }
  }
}
