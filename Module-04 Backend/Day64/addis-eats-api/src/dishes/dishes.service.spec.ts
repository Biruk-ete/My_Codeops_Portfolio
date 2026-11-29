import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { DishesService } from './dishes.service';
import { DISH_REPOSITORY } from './dish.repository';
import { RESTAURANT_REPOSITORY } from '../restaurants/restaurant.repository';
import { jest } from '@jest/globals';
import type { CreateDishDto } from './dto/create-dish.dto';
import type { UpdateDishDto } from './dto/update-dish.dto';
import type { Dish } from './dish.types';
import type { Restaurant } from '../restaurants/restaurant.types';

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

  const existingDish: Dish = {
    id: 1,
    restaurantId: 1,
    name: 'Doro Wat',
    priceSantim: 25000,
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

  it('should update a dish belonging to the restaurant', () => {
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
    expect(dishRepository.save).toHaveBeenCalledWith(updatedDish);
    expect(result).toEqual(updatedDish);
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
  });

  it('should reject updating a dish that does not exist', () => {
    expect(() => service.update(99, { name: 'Changed Dish' }, 1)).toThrow(
      NotFoundException,
    );

    expect(dishRepository.save).not.toHaveBeenCalled();
  });

  it('should delete a dish belonging to the restaurant', () => {
    dishRepository.byId.mockReturnValue(existingDish);

    service.remove(1, 1);

    expect(dishRepository.byId).toHaveBeenCalledWith(1);
    expect(dishRepository.delete).toHaveBeenCalledWith(1);
  });

  it('should reject deleting a dish owned by another restaurant', () => {
    dishRepository.byId.mockReturnValue({
      ...existingDish,
      restaurantId: 2,
    });

    expect(() => service.remove(1, 1)).toThrow(NotFoundException);
    expect(dishRepository.delete).not.toHaveBeenCalled();
  });

  it('should reject deleting a dish that does not exist', () => {
    expect(() => service.remove(99, 1)).toThrow(NotFoundException);
    expect(dishRepository.delete).not.toHaveBeenCalled();
  });
});
