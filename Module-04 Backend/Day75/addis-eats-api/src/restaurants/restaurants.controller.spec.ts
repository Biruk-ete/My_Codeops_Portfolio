import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { jest } from '@jest/globals';

import type { AuthenticatedUser } from '../auth/auth.types';
import { DishesService } from '../dishes/dishes.service';
import { FindDishesQuery } from '../dishes/dto/find-dishes-query.dto';
import { FindOrdersQuery } from '../orders/dto/find-orders-query.dto';
import { OrderService } from '../orders/order.service';
import { ImageUploadService } from '../storage/image-upload.service';
import { FindRestaurantsQuery } from './dto/find-restaurants-query.dto';
import { RestaurantsController } from './restaurants.controller';
import { RestaurantsService } from './restaurants.service';
import type { Restaurant } from './restaurant.types';

describe('RestaurantsController', () => {
  let controller: RestaurantsController;

  const restaurantsService = {
    findAll: jest.fn(),
    findOne: jest.fn<(id: number) => Restaurant>(),
    create: jest.fn(),
  };

  const dishesService = {
    findAll: jest.fn(),
  };

  const orderService = {
    findByRestaurantId: jest.fn(),
  };

  const imageUploadService = {
    upload: jest.fn(),
  };

  const restaurant: Restaurant = {
    id: 1,
    name: 'Yod Abyssinia',
    area: 'Bole',
    isOpen: true,
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    restaurantsService.findOne.mockImplementation((id) => ({
      ...restaurant,
      id,
    }));

    const module: TestingModule = await Test.createTestingModule({
      controllers: [RestaurantsController],
      providers: [
        { provide: RestaurantsService, useValue: restaurantsService },
        { provide: DishesService, useValue: dishesService },
        { provide: OrderService, useValue: orderService },
        { provide: ImageUploadService, useValue: imageUploadService },
      ],
    }).compile();

    controller = module.get<RestaurantsController>(RestaurantsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('findAll', () => {
    it('should return paginated restaurants', () => {
      const query = new FindRestaurantsQuery();
      const page = {
        items: [restaurant],
        total: 1,
        limit: 20,
        offset: 0,
      };

      restaurantsService.findAll.mockReturnValue(page);

      const result = controller.findAll(undefined, query);

      expect(restaurantsService.findAll).toHaveBeenCalledWith(query, undefined);
      expect(result).toEqual(page);
    });
  });

  describe('findDishes', () => {
    it('should return paginated dishes for a restaurant', () => {
      const query = new FindDishesQuery();
      const page = {
        items: [
          {
            id: 1,
            restaurantId: 1,
            name: 'Doro Wat',
            priceSantim: 25000,
          },
        ],
        total: 1,
        limit: 20,
        offset: 0,
      };

      dishesService.findAll.mockReturnValue(page);

      const result = controller.findDishes(1, query);

      expect(restaurantsService.findOne).toHaveBeenCalledWith(1);
      expect(dishesService.findAll).toHaveBeenCalledWith(1, query);
      expect(result).toEqual(page);
    });

    it('should reject dishes when the restaurant does not exist', () => {
      restaurantsService.findOne.mockImplementation(() => {
        throw new NotFoundException('Restaurant not found');
      });

      expect(() => controller.findDishes(99, new FindDishesQuery())).toThrow(
        NotFoundException,
      );

      expect(dishesService.findAll).not.toHaveBeenCalled();
    });
  });

  describe('findOrders', () => {
    it('should allow a restaurant user to view their own restaurant orders', () => {
      const user: AuthenticatedUser = {
        id: 'restaurant-user-1',
        email: 'restaurant1@addiseats.com',
        roles: ['restaurant'],
        restaurantId: 1,
      };

      const query = new FindOrdersQuery();
      const result = { items: [], total: 0, limit: 20, offset: 0 };

      orderService.findByRestaurantId.mockReturnValue(result);

      expect(controller.findOrders(1, query, { user } as never)).toEqual(
        result,
      );

      expect(orderService.findByRestaurantId).toHaveBeenCalledWith(1, query);
    });

    it('should hide another restaurant from a restaurant user', () => {
      const user: AuthenticatedUser = {
        id: 'restaurant-user-1',
        email: 'restaurant1@addiseats.com',
        roles: ['restaurant'],
        restaurantId: 1,
      };

      expect(() =>
        controller.findOrders(2, new FindOrdersQuery(), { user } as never),
      ).toThrow(NotFoundException);

      expect(orderService.findByRestaurantId).not.toHaveBeenCalled();
    });

    it('should allow staff to view any restaurant orders', () => {
      const user: AuthenticatedUser = {
        id: 'staff-user-1',
        email: 'staff@addiseats.com',
        roles: ['staff'],
      };

      const query = new FindOrdersQuery();
      const result = { items: [], total: 0, limit: 20, offset: 0 };

      orderService.findByRestaurantId.mockReturnValue(result);

      expect(controller.findOrders(2, query, { user } as never)).toEqual(
        result,
      );

      expect(orderService.findByRestaurantId).toHaveBeenCalledWith(2, query);
    });

    it('should reject a customer from viewing restaurant orders', () => {
      const user: AuthenticatedUser = {
        id: 'customer-user-1',
        email: 'customer@addiseats.com',
        roles: ['customer'],
      };

      expect(() =>
        controller.findOrders(1, new FindOrdersQuery(), { user } as never),
      ).toThrow(ForbiddenException);

      expect(orderService.findByRestaurantId).not.toHaveBeenCalled();
    });
  });
});
