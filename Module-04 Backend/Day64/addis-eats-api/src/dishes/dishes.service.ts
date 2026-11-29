import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DISH_REPOSITORY } from './dish.repository';
import type { DishRepository } from './dish.repository';
import { RESTAURANT_REPOSITORY } from '../restaurants/restaurant.repository';
import type { RestaurantRepository } from '../restaurants/restaurant.repository';
import type { Dish } from './dish.types';
import type { CreateDishDto } from './dto/create-dish.dto';
import type { UpdateDishDto } from './dto/update-dish.dto';
import { FindDishesQuery } from './dto/find-dishes-query.dto';
import type { Page } from '../common/page.types';

@Injectable()
export class DishesService {
  constructor(
    @Inject(DISH_REPOSITORY)
    private readonly repository: DishRepository,
    @Inject(RESTAURANT_REPOSITORY)
    private readonly restaurantRepository: RestaurantRepository,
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

    const updatedDish: Dish = {
      id: dish.id,
      restaurantId: dish.restaurantId,
      name: dto.name ?? dish.name,
      priceSantim: dto.priceSantim ?? dish.priceSantim,
      imageKey: dish.imageKey,
      thumbnailKey: dish.thumbnailKey,
    };

    return this.repository.save(updatedDish);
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
  }

  private findOneForRestaurant(id: number, restaurantId: number): Dish {
    const dish = this.repository.byId(id);

    if (!dish || dish.restaurantId !== restaurantId) {
      throw new NotFoundException('Dish not found');
    }

    return dish;
  }
}
