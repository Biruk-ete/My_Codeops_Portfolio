import { InMemoryDishDescriptionRepository } from './dish-description.repository';
import type { CreateDishDescriptionSuggestion } from './dish-description.types';

describe('InMemoryDishDescriptionRepository', () => {
  let repository: InMemoryDishDescriptionRepository;

  const suggestionInput: CreateDishDescriptionSuggestion = {
    dishId: 1,
    restaurantId: 1,
    generatedByUserId: 'restaurant-user-1',
    suggestedDescription: 'A traditional Ethiopian chicken stew.',
    rawOutput: 'A traditional Ethiopian chicken stew.',
    model: 'fake',
    promptVersion: 'dish-description-v1',
  };

  beforeEach(() => {
    repository = new InMemoryDishDescriptionRepository();
  });

  it('should create a pending suggestion with an ID and timestamp', () => {
    const result = repository.create(suggestionInput);

    expect(result).toMatchObject({
      id: 1,
      ...suggestionInput,
      status: 'PENDING',
    });
    expect(result.generatedAt).toBeDefined();
  });

  it('should retrieve a suggestion by ID', () => {
    const created = repository.create(suggestionInput);

    expect(repository.byId(created.id)).toEqual(created);
  });

  it('should return only pending suggestions', () => {
    const first = repository.create(suggestionInput);
    const second = repository.create({
      ...suggestionInput,
      dishId: 2,
    });

    repository.review(first.id, {
      status: 'APPROVED',
      reviewerId: 'staff-user-1',
      reviewedAt: new Date().toISOString(),
    });

    expect(repository.pending()).toEqual([second]);
  });

  it('should return suggestions belonging to a dish', () => {
    repository.create(suggestionInput);
    repository.create({
      ...suggestionInput,
      dishId: 2,
    });

    expect(repository.byDishId(1)).toHaveLength(1);
    expect(repository.byDishId(2)).toHaveLength(1);
    expect(repository.byDishId(3)).toHaveLength(0);
  });

  it('should record a review decision', () => {
    const created = repository.create(suggestionInput);

    const reviewed = repository.review(created.id, {
      status: 'APPROVED',
      reviewerId: 'staff-user-1',
      reviewedAt: '2026-12-06T18:00:00.000Z',
    });

    expect(reviewed.status).toBe('APPROVED');
    expect(reviewed.reviewerId).toBe('staff-user-1');
    expect(reviewed.reviewedAt).toBe('2026-12-06T18:00:00.000Z');
  });

  it('should supersede pending suggestions without deleting their history', () => {
    const first = repository.create(suggestionInput);
    const second = repository.create(suggestionInput);

    repository.supersedePendingByDishId(1);

    expect(repository.pending()).toHaveLength(0);
    expect(repository.byId(first.id)?.status).toBe('SUPERSEDED');
    expect(repository.byId(second.id)?.status).toBe('SUPERSEDED');
    expect(repository.byDishId(1)).toHaveLength(2);
  });

  it('should not supersede suggestions belonging to another dish', () => {
    const first = repository.create(suggestionInput);
    const second = repository.create({
      ...suggestionInput,
      dishId: 2,
    });

    repository.supersedePendingByDishId(1);

    expect(repository.byId(first.id)?.status).toBe('SUPERSEDED');
    expect(repository.byId(second.id)?.status).toBe('PENDING');
  });

  it('should not supersede suggestions that have already been reviewed', () => {
    const created = repository.create(suggestionInput);

    repository.review(created.id, {
      status: 'REJECTED',
      reviewerId: 'staff-user-1',
      reviewedAt: new Date().toISOString(),
    });

    repository.supersedePendingByDishId(1);

    expect(repository.byId(created.id)?.status).toBe('REJECTED');
  });

  it('should delete all suggestions belonging to a dish', () => {
    repository.create(suggestionInput);
    repository.create({
      ...suggestionInput,
      dishId: 2,
    });

    repository.deleteByDishId(1);

    expect(repository.byDishId(1)).toHaveLength(0);
    expect(repository.byDishId(2)).toHaveLength(1);
  });
});
