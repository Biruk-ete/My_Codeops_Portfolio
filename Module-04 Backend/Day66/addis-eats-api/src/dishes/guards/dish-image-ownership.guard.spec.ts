import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { jest } from '@jest/globals';
import type { AuthenticatedUser } from '../../auth/auth.types';
import type { Dish } from '../dish.types';
import { DishesService } from '../dishes.service';
import { DishImageOwnershipGuard } from './dish-image-ownership.guard';

describe('DishImageOwnershipGuard', () => {
  let guard: DishImageOwnershipGuard;

  let dishesService: {
    findOne: jest.Mock<(id: number) => Dish>;
  };

  const dish: Dish = {
    id: 1,
    restaurantId: 1,
    name: 'Test Dish',
    priceSantim: 15000,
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
    dishesService = {
      findOne: jest.fn<(id: number) => Dish>().mockReturnValue(dish),
    };

    guard = new DishImageOwnershipGuard(
      dishesService as unknown as DishesService,
    );
  });

  it('should allow a restaurant owner to upload an image for their dish', () => {
    const user: AuthenticatedUser = {
      id: 'user-1',
      email: 'restaurant@example.com',
      roles: ['restaurant'],
      restaurantId: 1,
    };

    expect(guard.canActivate(createContext('1', user))).toBe(true);
  });

  it('should allow staff to upload an image for a dish', () => {
    const user: AuthenticatedUser = {
      id: 'staff-1',
      email: 'staff@example.com',
      roles: ['staff'],
    };

    expect(guard.canActivate(createContext('1', user))).toBe(true);
  });

  it('should reject a restaurant owner accessing another restaurant dish', () => {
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
    'should reject an invalid dish ID: "%s"',
    (id) => {
      expect(() => guard.canActivate(createContext(id))).toThrow(
        BadRequestException,
      );
    },
  );

  it('should check that the dish exists before allowing staff access', () => {
    dishesService.findOne.mockImplementation(() => {
      throw new NotFoundException('Dish not found');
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
