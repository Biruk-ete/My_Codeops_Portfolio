import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { RestaurantsService } from './restaurants.service';
import { RESTAURANT_REPOSITORY } from './restaurant.repository';
import { FindRestaurantsQuery } from './dto/find-restaurants-query.dto';
import { jest } from '@jest/globals';
import type { Restaurant } from './restaurant.types';

describe('RestaurantsService', () => {
  let service: RestaurantsService;

  const restaurantRepository = {
    all: jest.fn(),
    byId: jest.fn(),
    save: jest.fn(),
  };

  const existingRestaurant: Restaurant = {
    id: 1,
    name: 'Yod Abyssinia',
    area: 'Bole',
    isOpen: true,
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    restaurantRepository.all.mockReturnValue([]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RestaurantsService,
        {
          provide: RESTAURANT_REPOSITORY,
          useValue: restaurantRepository,
        },
      ],
    }).compile();

    service = module.get<RestaurantsService>(RestaurantsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should return a paginated restaurant response', () => {
    const query = new FindRestaurantsQuery();

    expect(service.findAll(query)).toEqual({
      items: [],
      total: 0,
      limit: 20,
      offset: 0,
    });
  });

  it('should update restaurant image references without changing other fields', () => {
    const updatedRestaurant: Restaurant = {
      ...existingRestaurant,
      imageKey: 'restaurants/1/new-image.webp',
      thumbnailKey: 'restaurants/1/new-image.thumb.webp',
    };

    restaurantRepository.byId.mockReturnValue(existingRestaurant);
    restaurantRepository.save.mockReturnValue(updatedRestaurant);

    const result = service.updateImage(
      1,
      'restaurants/1/new-image.webp',
      'restaurants/1/new-image.thumb.webp',
    );

    expect(restaurantRepository.byId).toHaveBeenCalledWith(1);
    expect(restaurantRepository.save).toHaveBeenCalledWith(updatedRestaurant);
    expect(result.name).toBe(existingRestaurant.name);
    expect(result.area).toBe(existingRestaurant.area);
    expect(result.isOpen).toBe(existingRestaurant.isOpen);
    expect(result.imageKey).toBe(updatedRestaurant.imageKey);
    expect(result.thumbnailKey).toBe(updatedRestaurant.thumbnailKey);
  });

  it('should reject updating images for a restaurant that does not exist', () => {
    restaurantRepository.byId.mockReturnValue(undefined);

    expect(() =>
      service.updateImage(
        99,
        'restaurants/99/new-image.webp',
        'restaurants/99/new-image.thumb.webp',
      ),
    ).toThrow(NotFoundException);

    expect(restaurantRepository.save).not.toHaveBeenCalled();
  });
});
