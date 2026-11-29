import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { jest } from '@jest/globals';
import type { AuthenticatedUser } from '../../auth/auth.types';
import type { Restaurant } from '../restaurant.types';
import { RestaurantsService } from '../restaurants.service';
import { RestaurantImageOwnershipGuard } from './restaurant-image-ownership.guard';

describe('RestaurantImageOwnershipGuard', () => {
  let guard: RestaurantImageOwnershipGuard;

  let restaurantsService: {
    findOne: jest.Mock<(id: number) => Restaurant>;
  };

  const restaurant: Restaurant = {
    id: 1,
    name: 'Test Restaurant',
    area: 'Bole',
    isOpen: true,
  };

  const createContext = (
    id: string,
    user?: AuthenticatedUser,
  ): ExecutionContext =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({
          params: { id },
          user,
        }),
      }),
    }) as ExecutionContext;

  beforeEach(() => {
    restaurantsService = {
      findOne: jest
        .fn<(id: number) => Restaurant>()
        .mockReturnValue(restaurant),
    };

    guard = new RestaurantImageOwnershipGuard(
      restaurantsService as unknown as RestaurantsService,
    );
  });

  it('should allow a restaurant owner to upload an image', () => {
    const user: AuthenticatedUser = {
      id: 'user-1',
      email: 'restaurant@example.com',
      roles: ['restaurant'],
      restaurantId: 1,
    };

    expect(guard.canActivate(createContext('1', user))).toBe(true);
  });

  it('should allow staff to upload an image', () => {
    const user: AuthenticatedUser = {
      id: 'staff-1',
      email: 'staff@example.com',
      roles: ['staff'],
    };

    expect(guard.canActivate(createContext('1', user))).toBe(true);
  });

  it('should reject a restaurant owner accessing another restaurant', () => {
    const user: AuthenticatedUser = {
      id: 'user-2',
      email: 'restaurant2@example.com',
      roles: ['restaurant'],
      restaurantId: 2,
    };

    expect(() => guard.canActivate(createContext('1', user))).toThrow(
      NotFoundException,
    );
  });

  it('should reject users without the restaurant role', () => {
    const user: AuthenticatedUser = {
      id: 'customer-1',
      email: 'customer@example.com',
      roles: ['customer'],
    };

    expect(() => guard.canActivate(createContext('1', user))).toThrow(
      NotFoundException,
    );
  });

  it('should reject requests without an authenticated user', () => {
    expect(() => guard.canActivate(createContext('1'))).toThrow(
      NotFoundException,
    );
  });

  it.each(['0', '-1', 'abc', '1.5', ''])(
    'should reject an invalid restaurant ID: "%s"',
    (id) => {
      expect(() => guard.canActivate(createContext(id))).toThrow(
        BadRequestException,
      );
    },
  );

  it('should check that the restaurant exists before allowing staff access', () => {
    restaurantsService.findOne.mockImplementation(() => {
      throw new NotFoundException('Restaurant not found');
    });

    const staff: AuthenticatedUser = {
      id: 'staff-1',
      email: 'staff@example.com',
      roles: ['staff'],
    };

    expect(() => guard.canActivate(createContext('1', staff))).toThrow(
      NotFoundException,
    );
  });
});
