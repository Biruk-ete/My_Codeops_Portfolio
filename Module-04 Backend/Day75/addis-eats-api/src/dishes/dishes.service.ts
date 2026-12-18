import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { DISH_REPOSITORY } from './dish.repository';
import type { DishRepository } from './dish.repository';
import { RESTAURANT_REPOSITORY } from '../restaurants/restaurant.repository';
import type { RestaurantRepository } from '../restaurants/restaurant.repository';
import { DISH_DESCRIPTION_REPOSITORY } from './dish-description.repository';
import type { DishDescriptionRepository } from './dish-description.repository';
import type {
  CreateDishDescriptionSuggestion,
  DishDescriptionSuggestion,
  ReviewDishDescriptionSuggestion,
} from './dish-description.types';
import type { Dish } from './dish.types';
import type { CreateDishDto } from './dto/create-dish.dto';
import type { UpdateDishDto } from './dto/update-dish.dto';
import { FindDishesQuery } from './dto/find-dishes-query.dto';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import type { Page } from '../common/page.types';
import { DISH_UPDATED, DishUpdatedEvent } from '../orders/order.events';

@Injectable()
export class DishesService {
  constructor(
    @Inject(DISH_REPOSITORY)
    private readonly repository: DishRepository,
    @Inject(RESTAURANT_REPOSITORY)
    private readonly restaurantRepository: RestaurantRepository,
    @Inject(DISH_DESCRIPTION_REPOSITORY)
    private readonly descriptionRepository: DishDescriptionRepository,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  findAll(
    restaurantId?: number,
    query: FindDishesQuery = new FindDishesQuery(),
  ): Page<Dish> {
    let dishes =
      restaurantId !== undefined
        ? this.repository.byRestaurantId(restaurantId)
        : this.repository.all();

    const descending = query.sort.startsWith('-');

    const sortField = (descending ? query.sort.slice(1) : query.sort) as
      'name' | 'priceSantim';

    dishes.sort((a, b) => {
      const result =
        typeof a[sortField] === 'string'
          ? String(a[sortField]).localeCompare(String(b[sortField]))
          : Number(a[sortField]) - Number(b[sortField]);

      return descending ? -result : result;
    });

    const total = dishes.length;
    const items = dishes.slice(query.offset, query.offset + query.limit);

    return {
      items,
      total,
      limit: query.limit,
      offset: query.offset,
    };
  }

  findOne(id: number): Dish {
    const dish = this.repository.byId(id);

    if (!dish) {
      throw new NotFoundException(`Dish with ID ${id} not found`);
    }

    return dish;
  }

  create(dto: CreateDishDto, restaurantId: number): Dish {
    if (!Number.isInteger(restaurantId) || restaurantId <= 0) {
      throw new ForbiddenException(
        'Restaurant account has no assigned restaurant',
      );
    }

    const restaurant = this.restaurantRepository.byId(restaurantId);

    if (!restaurant) {
      throw new NotFoundException(
        `Restaurant with ID ${restaurantId} not found`,
      );
    }

    const nextId =
      Math.max(0, ...this.repository.all().map((dish) => dish.id)) + 1;

    const dish: Dish = {
      id: nextId,
      restaurantId,
      name: dto.name,
      priceSantim: dto.priceSantim,
    };

    return this.repository.save(dish);
  }

  update(id: number, dto: UpdateDishDto, restaurantId: number): Dish {
    const dish = this.findOneForRestaurant(id, restaurantId);
    const nameChanged = dto.name !== undefined && dto.name !== dish.name;

    if (nameChanged) {
      this.descriptionRepository.supersedePendingByDishId(id);
    }

    const updatedDish: Dish = {
      ...dish,
      name: dto.name ?? dish.name,
      priceSantim: dto.priceSantim ?? dish.priceSantim,
      ...(nameChanged ? { description: undefined } : {}),
    };

    const savedDish = this.repository.save(updatedDish);

    this.eventEmitter.emit(
      DISH_UPDATED,
      new DishUpdatedEvent(
        savedDish.id,
        savedDish.restaurantId,
        savedDish.name,
        savedDish.priceSantim,
      ),
    );

    return savedDish;
  }

  updateImage(id: number, imageKey: string, thumbnailKey: string): Dish {
    const dish = this.findOne(id);

    const updatedDish: Dish = {
      ...dish,
      imageKey,
      thumbnailKey,
    };

    return this.repository.save(updatedDish);
  }

  remove(id: number, restaurantId: number): void {
    this.findOneForRestaurant(id, restaurantId);
    this.repository.delete(id);
    this.descriptionRepository.deleteByDishId(id);
  }

  createDescriptionSuggestion(
    input: CreateDishDescriptionSuggestion,
  ): DishDescriptionSuggestion {
    const dish = this.findOne(input.dishId);

    if (dish.restaurantId !== input.restaurantId) {
      throw new NotFoundException('Dish not found');
    }

    if (!input.suggestedDescription.trim()) {
      throw new ConflictException('Generated description cannot be empty');
    }

    return this.descriptionRepository.create(input);
  }

  findPendingDescriptionSuggestions(
    query: PaginationQueryDto = new PaginationQueryDto(),
  ): Page<DishDescriptionSuggestion> {
    const suggestions = this.descriptionRepository.pending();
    const total = suggestions.length;
    const items = suggestions.slice(query.offset, query.offset + query.limit);

    return {
      items,
      total,
      limit: query.limit,
      offset: query.offset,
    };
  }

  reviewDescriptionSuggestion(
    suggestionId: number,
    review: ReviewDishDescriptionSuggestion,
  ): DishDescriptionSuggestion {
    const suggestion = this.descriptionRepository.byId(suggestionId);

    if (!suggestion) {
      throw new NotFoundException(
        `Description suggestion with ID ${suggestionId} not found`,
      );
    }

    if (suggestion.status !== 'PENDING') {
      throw new ConflictException('Description suggestion is not pending');
    }

    if (suggestion.generatedByUserId === review.reviewerId) {
      throw new ForbiddenException(
        'The suggestion creator cannot review their own suggestion',
      );
    }

    const reviewedSuggestion = this.descriptionRepository.review(
      suggestionId,
      review,
    );

    if (review.status === 'APPROVED') {
      const dish = this.findOne(suggestion.dishId);

      this.repository.save({
        ...dish,
        description: suggestion.suggestedDescription,
      });
    }

    return reviewedSuggestion;
  }

  private findOneForRestaurant(id: number, restaurantId: number): Dish {
    const dish = this.findOne(id);

    if (dish.restaurantId !== restaurantId) {
      throw new NotFoundException('Dish not found');
    }

    return dish;
  }
}
