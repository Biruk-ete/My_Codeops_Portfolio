import { Test, TestingModule } from '@nestjs/testing';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { jest } from '@jest/globals';

import { DishesService } from './dishes.service';
import { DISH_REPOSITORY } from './dish.repository';
import { RESTAURANT_REPOSITORY } from '../restaurants/restaurant.repository';
import { DISH_DESCRIPTION_REPOSITORY } from './dish-description.repository';
import { DISH_UPDATED, DishUpdatedEvent } from '../orders/order.events';

import type { CreateDishDto } from './dto/create-dish.dto';
import type { UpdateDishDto } from './dto/update-dish.dto';
import type { Dish } from './dish.types';
import type { Restaurant } from '../restaurants/restaurant.types';
import type { Page } from '../common/page.types';
import type { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import type {
  CreateDishDescriptionSuggestion,
  DishDescriptionSuggestion,
  ReviewDishDescriptionSuggestion,
} from './dish-description.types';

describe('DishesService', () => {
  let service: DishesService;

  const dishRepository = {
    all: jest.fn<() => Dish[]>(),
    byId: jest.fn<(id: number) => Dish | undefined>(),
    byRestaurantId: jest.fn<(id: number) => Dish[]>(),
    save: jest.fn<(dish: Dish) => Dish>(),
    delete: jest.fn<(id: number) => void>(),
  };

  const restaurantRepository = {
    all: jest.fn<() => Restaurant[]>(),
    byId: jest.fn<(id: number) => Restaurant | undefined>(),
    save: jest.fn<(restaurant: Restaurant) => Restaurant>(),
  };

  const descriptionRepository = {
    create:
      jest.fn<
        (input: CreateDishDescriptionSuggestion) => DishDescriptionSuggestion
      >(),
    byId: jest.fn<(id: number) => DishDescriptionSuggestion | undefined>(),
    pending: jest.fn<() => DishDescriptionSuggestion[]>(),
    byDishId: jest.fn<(dishId: number) => DishDescriptionSuggestion[]>(),
    review:
      jest.fn<
        (
          id: number,
          review: ReviewDishDescriptionSuggestion,
        ) => DishDescriptionSuggestion
      >(),
    supersedePendingByDishId: jest.fn<(dishId: number) => void>(),
    deleteByDishId: jest.fn<(dishId: number) => void>(),
  };

  const eventEmitter = {
    emit: jest.fn(),
  };

  const existingDish: Dish = {
    id: 1,
    restaurantId: 1,
    name: 'Doro Wat',
    priceSantim: 25000,
  };

  const pendingSuggestion: DishDescriptionSuggestion = {
    id: 1,
    dishId: 1,
    restaurantId: 1,
    generatedByUserId: 'restaurant-user-1',
    suggestedDescription: 'A traditional Ethiopian chicken stew.',
    rawOutput: 'A traditional Ethiopian chicken stew.',
    model: 'fake',
    promptVersion: 'dish-description-v1',
    status: 'PENDING',
    generatedAt: '2026-12-06T18:00:00.000Z',
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    dishRepository.all.mockReturnValue([]);
    dishRepository.byId.mockReturnValue(undefined);

    restaurantRepository.byId.mockReturnValue({
      id: 1,
      name: 'Yod Abyssinia',
      area: 'Bole',
      isOpen: true,
    });

    descriptionRepository.byId.mockReturnValue(undefined);
    descriptionRepository.pending.mockReturnValue([]);
    descriptionRepository.byDishId.mockReturnValue([]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DishesService,
        {
          provide: DISH_REPOSITORY,
          useValue: dishRepository,
        },
        {
          provide: RESTAURANT_REPOSITORY,
          useValue: restaurantRepository,
        },
        {
          provide: DISH_DESCRIPTION_REPOSITORY,
          useValue: descriptionRepository,
        },
        {
          provide: EventEmitter2,
          useValue: eventEmitter,
        },
      ],
    }).compile();

    service = module.get<DishesService>(DishesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should create a dish for the supplied restaurant ID', () => {
    const dto: CreateDishDto = {
      name: 'Doro Wat',
      priceSantim: 25000,
    };

    const savedDish: Dish = {
      id: 1,
      restaurantId: 1,
      name: 'Doro Wat',
      priceSantim: 25000,
    };

    dishRepository.save.mockReturnValue(savedDish);

    const result = service.create(dto, 1);

    expect(restaurantRepository.byId).toHaveBeenCalledWith(1);
    expect(dishRepository.save).toHaveBeenCalledWith(savedDish);
    expect(result).toEqual(savedDish);
    expect(eventEmitter.emit).not.toHaveBeenCalled();
  });

  it('should reject an invalid restaurant ID', () => {
    const dto: CreateDishDto = {
      name: 'Doro Wat',
      priceSantim: 25000,
    };

    expect(() => service.create(dto, 0)).toThrow(ForbiddenException);
    expect(restaurantRepository.byId).not.toHaveBeenCalled();
  });

  it('should reject a restaurant that does not exist', () => {
    const dto: CreateDishDto = {
      name: 'Doro Wat',
      priceSantim: 25000,
    };

    restaurantRepository.byId.mockReturnValue(undefined);

    expect(() => service.create(dto, 99)).toThrow(NotFoundException);
    expect(dishRepository.save).not.toHaveBeenCalled();
  });

  it('should update a dish belonging to the restaurant and emit an event', () => {
    const dto: UpdateDishDto = {
      name: 'Special Doro Wat',
      priceSantim: 30000,
    };

    const updatedDish: Dish = {
      ...existingDish,
      ...dto,
    };

    dishRepository.byId.mockReturnValue(existingDish);
    dishRepository.save.mockReturnValue(updatedDish);

    const result = service.update(1, dto, 1);

    expect(dishRepository.byId).toHaveBeenCalledWith(1);
    expect(descriptionRepository.supersedePendingByDishId).toHaveBeenCalledWith(
      1,
    );
    expect(dishRepository.save).toHaveBeenCalledWith(updatedDish);
    expect(result).toEqual(updatedDish);

    expect(eventEmitter.emit).toHaveBeenCalledWith(
      DISH_UPDATED,
      new DishUpdatedEvent(1, 1, 'Special Doro Wat', 30000),
    );
  });

  it('should preserve an approved description when updating the price', () => {
    const dishWithDescription: Dish = {
      ...existingDish,
      description: 'A traditional Ethiopian chicken stew.',
    };

    const updatedDish: Dish = {
      ...dishWithDescription,
      priceSantim: 30000,
    };

    dishRepository.byId.mockReturnValue(dishWithDescription);
    dishRepository.save.mockReturnValue(updatedDish);

    const result = service.update(1, { priceSantim: 30000 }, 1);

    expect(result.description).toBe(dishWithDescription.description);
    expect(
      descriptionRepository.supersedePendingByDishId,
    ).not.toHaveBeenCalled();

    expect(eventEmitter.emit).toHaveBeenCalledWith(
      DISH_UPDATED,
      new DishUpdatedEvent(1, 1, 'Doro Wat', 30000),
    );
  });

  it('should clear the approved description when the dish name changes', () => {
    const dishWithDescription: Dish = {
      ...existingDish,
      description: 'An old description.',
    };

    const updatedDish: Dish = {
      ...dishWithDescription,
      name: 'New Dish Name',
      description: undefined,
    };

    dishRepository.byId.mockReturnValue(dishWithDescription);
    dishRepository.save.mockImplementation((dish) => dish);

    const result = service.update(1, { name: 'New Dish Name' }, 1);

    expect(result.name).toBe('New Dish Name');
    expect(result.description).toBeUndefined();
    expect(descriptionRepository.supersedePendingByDishId).toHaveBeenCalledWith(
      1,
    );
    expect(eventEmitter.emit).toHaveBeenCalledWith(
      DISH_UPDATED,
      new DishUpdatedEvent(1, 1, 'New Dish Name', 25000),
    );
  });

  it('should preserve unchanged dish fields when updating one field', () => {
    const dto: UpdateDishDto = {
      priceSantim: 30000,
    };

    const updatedDish: Dish = {
      ...existingDish,
      priceSantim: 30000,
    };

    dishRepository.byId.mockReturnValue(existingDish);
    dishRepository.save.mockReturnValue(updatedDish);

    const result = service.update(1, dto, 1);

    expect(result).toEqual(updatedDish);
    expect(result.name).toBe(existingDish.name);
    expect(result.restaurantId).toBe(existingDish.restaurantId);
  });

  it('should update dish image references without changing other fields', () => {
    const updatedDish: Dish = {
      ...existingDish,
      imageKey: 'dishes/1/new-image.webp',
      thumbnailKey: 'dishes/1/new-image.thumb.webp',
    };

    dishRepository.byId.mockReturnValue(existingDish);
    dishRepository.save.mockReturnValue(updatedDish);

    const result = service.updateImage(
      1,
      'dishes/1/new-image.webp',
      'dishes/1/new-image.thumb.webp',
    );

    expect(dishRepository.byId).toHaveBeenCalledWith(1);
    expect(dishRepository.save).toHaveBeenCalledWith(updatedDish);
    expect(result.name).toBe(existingDish.name);
    expect(result.priceSantim).toBe(existingDish.priceSantim);
    expect(result.restaurantId).toBe(existingDish.restaurantId);
    expect(result.imageKey).toBe(updatedDish.imageKey);
    expect(result.thumbnailKey).toBe(updatedDish.thumbnailKey);
    expect(eventEmitter.emit).not.toHaveBeenCalled();
  });

  it('should reject updating a dish owned by another restaurant', () => {
    dishRepository.byId.mockReturnValue({
      ...existingDish,
      restaurantId: 2,
    });

    expect(() => service.update(1, { name: 'Changed Dish' }, 1)).toThrow(
      NotFoundException,
    );

    expect(dishRepository.save).not.toHaveBeenCalled();
    expect(eventEmitter.emit).not.toHaveBeenCalled();
  });

  it('should reject updating a dish that does not exist', () => {
    expect(() => service.update(99, { name: 'Changed Dish' }, 1)).toThrow(
      NotFoundException,
    );

    expect(dishRepository.save).not.toHaveBeenCalled();
    expect(eventEmitter.emit).not.toHaveBeenCalled();
  });

  it('should create a dish description suggestion', () => {
    dishRepository.byId.mockReturnValue(existingDish);
    descriptionRepository.create.mockReturnValue(pendingSuggestion);

    const input: CreateDishDescriptionSuggestion = {
      dishId: 1,
      restaurantId: 1,
      generatedByUserId: 'restaurant-user-1',
      suggestedDescription: 'A traditional Ethiopian chicken stew.',
      rawOutput: 'A traditional Ethiopian chicken stew.',
      model: 'fake',
      promptVersion: 'dish-description-v1',
    };

    const result = service.createDescriptionSuggestion(input);

    expect(descriptionRepository.create).toHaveBeenCalledWith(input);
    expect(result).toEqual(pendingSuggestion);
  });

  it('should reject a suggestion for a dish owned by another restaurant', () => {
    dishRepository.byId.mockReturnValue({
      ...existingDish,
      restaurantId: 2,
    });

    expect(() =>
      service.createDescriptionSuggestion({
        dishId: 1,
        restaurantId: 1,
        generatedByUserId: 'restaurant-user-1',
        suggestedDescription: 'A description.',
        rawOutput: 'A description.',
        model: 'fake',
        promptVersion: 'dish-description-v1',
      }),
    ).toThrow(NotFoundException);

    expect(descriptionRepository.create).not.toHaveBeenCalled();
  });

  it('should reject an empty generated description', () => {
    dishRepository.byId.mockReturnValue(existingDish);

    expect(() =>
      service.createDescriptionSuggestion({
        dishId: 1,
        restaurantId: 1,
        generatedByUserId: 'restaurant-user-1',
        suggestedDescription: '   ',
        rawOutput: '   ',
        model: 'fake',
        promptVersion: 'dish-description-v1',
      }),
    ).toThrow(ConflictException);

    expect(descriptionRepository.create).not.toHaveBeenCalled();
  });

  it('should return paginated pending description suggestions', () => {
    descriptionRepository.pending.mockReturnValue([pendingSuggestion]);

    const expectedPage: Page<DishDescriptionSuggestion> = {
      items: [pendingSuggestion],
      total: 1,
      limit: 20,
      offset: 0,
    };

    expect(service.findPendingDescriptionSuggestions()).toEqual(expectedPage);
  });

  it('should apply limit and offset when returning pending suggestions', () => {
    const secondSuggestion: DishDescriptionSuggestion = {
      ...pendingSuggestion,
      id: 2,
      dishId: 2,
    };

    const thirdSuggestion: DishDescriptionSuggestion = {
      ...pendingSuggestion,
      id: 3,
      dishId: 3,
    };

    descriptionRepository.pending.mockReturnValue([
      pendingSuggestion,
      secondSuggestion,
      thirdSuggestion,
    ]);

    const query: PaginationQueryDto = {
      limit: 1,
      offset: 1,
    };

    const expectedPage: Page<DishDescriptionSuggestion> = {
      items: [secondSuggestion],
      total: 3,
      limit: 1,
      offset: 1,
    };

    expect(service.findPendingDescriptionSuggestions(query)).toEqual(
      expectedPage,
    );
  });

  it('should approve a suggestion and publish its description', () => {
    const review: ReviewDishDescriptionSuggestion = {
      status: 'APPROVED',
      reviewerId: 'staff-user-1',
      reviewedAt: '2026-12-06T19:00:00.000Z',
    };

    const approvedSuggestion: DishDescriptionSuggestion = {
      ...pendingSuggestion,
      ...review,
    };

    descriptionRepository.byId.mockReturnValue(pendingSuggestion);
    descriptionRepository.review.mockReturnValue(approvedSuggestion);
    dishRepository.byId.mockReturnValue(existingDish);
    dishRepository.save.mockImplementation((dish) => dish);

    const result = service.reviewDescriptionSuggestion(1, review);

    expect(descriptionRepository.review).toHaveBeenCalledWith(1, review);
    expect(dishRepository.save).toHaveBeenCalledWith({
      ...existingDish,
      description: pendingSuggestion.suggestedDescription,
    });
    expect(result).toEqual(approvedSuggestion);
    expect(eventEmitter.emit).not.toHaveBeenCalled();
  });

  it('should reject a suggestion without publishing its description', () => {
    const review: ReviewDishDescriptionSuggestion = {
      status: 'REJECTED',
      reviewerId: 'staff-user-1',
      reviewedAt: '2026-12-06T19:00:00.000Z',
    };

    const rejectedSuggestion: DishDescriptionSuggestion = {
      ...pendingSuggestion,
      ...review,
    };

    descriptionRepository.byId.mockReturnValue(pendingSuggestion);
    descriptionRepository.review.mockReturnValue(rejectedSuggestion);

    const result = service.reviewDescriptionSuggestion(1, review);

    expect(result.status).toBe('REJECTED');
    expect(dishRepository.save).not.toHaveBeenCalled();
  });

  it('should prevent the suggestion creator from reviewing their own suggestion', () => {
    descriptionRepository.byId.mockReturnValue(pendingSuggestion);

    expect(() =>
      service.reviewDescriptionSuggestion(1, {
        status: 'APPROVED',
        reviewerId: 'restaurant-user-1',
        reviewedAt: new Date().toISOString(),
      }),
    ).toThrow(ForbiddenException);

    expect(descriptionRepository.review).not.toHaveBeenCalled();
    expect(dishRepository.save).not.toHaveBeenCalled();
  });

  it('should reject reviewing a suggestion that is not pending', () => {
    descriptionRepository.byId.mockReturnValue({
      ...pendingSuggestion,
      status: 'SUPERSEDED',
    });

    expect(() =>
      service.reviewDescriptionSuggestion(1, {
        status: 'APPROVED',
        reviewerId: 'staff-user-1',
        reviewedAt: new Date().toISOString(),
      }),
    ).toThrow(ConflictException);

    expect(descriptionRepository.review).not.toHaveBeenCalled();
  });

  it('should reject reviewing a suggestion that does not exist', () => {
    expect(() =>
      service.reviewDescriptionSuggestion(99, {
        status: 'APPROVED',
        reviewerId: 'staff-user-1',
        reviewedAt: new Date().toISOString(),
      }),
    ).toThrow(NotFoundException);
  });

  it('should delete a dish and its description suggestions', () => {
    dishRepository.byId.mockReturnValue(existingDish);

    service.remove(1, 1);

    expect(dishRepository.delete).toHaveBeenCalledWith(1);
    expect(descriptionRepository.deleteByDishId).toHaveBeenCalledWith(1);
    expect(eventEmitter.emit).not.toHaveBeenCalled();
  });

  it('should reject deleting a dish owned by another restaurant', () => {
    dishRepository.byId.mockReturnValue({
      ...existingDish,
      restaurantId: 2,
    });

    expect(() => service.remove(1, 1)).toThrow(NotFoundException);
    expect(dishRepository.delete).not.toHaveBeenCalled();
    expect(descriptionRepository.deleteByDishId).not.toHaveBeenCalled();
  });

  it('should reject deleting a dish that does not exist', () => {
    expect(() => service.remove(99, 1)).toThrow(NotFoundException);
    expect(dishRepository.delete).not.toHaveBeenCalled();
    expect(descriptionRepository.deleteByDishId).not.toHaveBeenCalled();
  });
});
