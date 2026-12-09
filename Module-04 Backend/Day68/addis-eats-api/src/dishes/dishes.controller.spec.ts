import { ForbiddenException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { jest } from '@jest/globals';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { Dish } from './dish.types';
import type { DishDescriptionSuggestion } from './dish-description.types';
import { DishesController } from './dishes.controller';
import { DishesService } from './dishes.service';
import type { CreateDishDto } from './dto/create-dish.dto';
import type { UpdateDishDto } from './dto/update-dish.dto';
import { ImageUploadService } from '../storage/image-upload.service';

describe('DishesController', () => {
  let controller: DishesController;

  const dishesService = {
    findAll: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn<(dto: CreateDishDto, restaurantId: number) => Dish>(),
    update:
      jest.fn<(id: number, dto: UpdateDishDto, restaurantId: number) => Dish>(),
    remove: jest.fn<(id: number, restaurantId: number) => void>(),
    findPendingDescriptionSuggestions:
      jest.fn<() => DishDescriptionSuggestion[]>(),
    reviewDescriptionSuggestion: jest.fn(),
  };

  const imageUploadService = {
    upload: jest.fn(),
  };

  const user: AuthenticatedUser = {
    id: 'user-1',
    email: 'restaurant@example.com',
    roles: ['restaurant'],
    restaurantId: 1,
  };

  const staffUser: AuthenticatedUser = {
    id: 'staff-1',
    email: 'staff@example.com',
    roles: ['staff'],
  };

  const dish: Dish = {
    id: 1,
    restaurantId: 1,
    name: 'Doro Wat',
    priceSantim: 25000,
  };

  const suggestion: DishDescriptionSuggestion = {
    id: 1,
    dishId: 1,
    restaurantId: 1,
    generatedByUserId: 'user-1',
    suggestedDescription: 'A traditional Ethiopian chicken stew.',
    rawOutput: 'A traditional Ethiopian chicken stew.',
    model: 'fake',
    promptVersion: 'dish-description-v1',
    status: 'PENDING',
    generatedAt: '2026-12-06T18:00:00.000Z',
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [DishesController],
      providers: [
        {
          provide: DishesService,
          useValue: dishesService,
        },
        {
          provide: ImageUploadService,
          useValue: imageUploadService,
        },
      ],
    }).compile();

    controller = module.get<DishesController>(DishesController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should create a dish using the authenticated restaurant ID', () => {
    const dto: CreateDishDto = {
      name: 'Doro Wat',
      priceSantim: 25000,
    };

    const location = jest.fn();
    dishesService.create.mockReturnValue(dish);

    const result = controller.create(
      dto,
      { user } as never,
      { location } as never,
    );

    expect(dishesService.create).toHaveBeenCalledWith(dto, 1);
    expect(location).toHaveBeenCalledWith('/api/v1/dishes/1');
    expect(result).toEqual(dish);
  });

  it('should reject creating a dish without an assigned restaurant', () => {
    const dto: CreateDishDto = {
      name: 'Doro Wat',
      priceSantim: 25000,
    };

    const userWithoutRestaurant: AuthenticatedUser = {
      id: 'user-1',
      email: 'restaurant@example.com',
      roles: ['restaurant'],
    };

    expect(() =>
      controller.create(
        dto,
        { user: userWithoutRestaurant } as never,
        {} as never,
      ),
    ).toThrow(ForbiddenException);

    expect(dishesService.create).not.toHaveBeenCalled();
  });

  it('should update a dish using the authenticated restaurant ID', () => {
    const dto: UpdateDishDto = {
      name: 'Special Doro Wat',
    };

    dishesService.update.mockReturnValue({
      ...dish,
      name: 'Special Doro Wat',
    });

    const result = controller.update(1, dto, { user } as never);

    expect(dishesService.update).toHaveBeenCalledWith(1, dto, 1);
    expect(result.name).toBe('Special Doro Wat');
  });

  it('should reject updating a dish without an assigned restaurant', () => {
    const userWithoutRestaurant: AuthenticatedUser = {
      id: 'user-1',
      email: 'restaurant@example.com',
      roles: ['restaurant'],
    };

    expect(() =>
      controller.update(1, { name: 'Changed Dish' }, {
        user: userWithoutRestaurant,
      } as never),
    ).toThrow(ForbiddenException);

    expect(dishesService.update).not.toHaveBeenCalled();
  });

  it('should delete a dish using the authenticated restaurant ID', () => {
    controller.remove(1, { user } as never);

    expect(dishesService.remove).toHaveBeenCalledWith(1, 1);
  });

  it('should reject deleting a dish without an assigned restaurant', () => {
    const userWithoutRestaurant: AuthenticatedUser = {
      id: 'user-1',
      email: 'restaurant@example.com',
      roles: ['restaurant'],
    };

    expect(() =>
      controller.remove(1, { user: userWithoutRestaurant } as never),
    ).toThrow(ForbiddenException);

    expect(dishesService.remove).not.toHaveBeenCalled();
  });

  it('should return pending description suggestions', () => {
    dishesService.findPendingDescriptionSuggestions.mockReturnValue([
      suggestion,
    ]);

    const result = controller.findPendingDescriptionSuggestions();

    expect(dishesService.findPendingDescriptionSuggestions).toHaveBeenCalled();
    expect(result).toEqual([suggestion]);
  });

  it('should approve a suggestion using the authenticated staff ID', () => {
    const approvedSuggestion: DishDescriptionSuggestion = {
      ...suggestion,
      status: 'APPROVED',
      reviewerId: staffUser.id,
    };

    dishesService.reviewDescriptionSuggestion.mockReturnValue(
      approvedSuggestion,
    );

    const result = controller.approveDescriptionSuggestion(1, {
      user: staffUser,
    } as never);

    expect(dishesService.reviewDescriptionSuggestion).toHaveBeenCalledWith(
      1,
      expect.objectContaining({
        status: 'APPROVED',
        reviewerId: staffUser.id,
      }),
    );
    expect(result).toEqual(approvedSuggestion);
  });

  it('should reject a suggestion using the authenticated staff ID', () => {
    const rejectedSuggestion: DishDescriptionSuggestion = {
      ...suggestion,
      status: 'REJECTED',
      reviewerId: staffUser.id,
    };

    dishesService.reviewDescriptionSuggestion.mockReturnValue(
      rejectedSuggestion,
    );

    const result = controller.rejectDescriptionSuggestion(1, {
      user: staffUser,
    } as never);

    expect(dishesService.reviewDescriptionSuggestion).toHaveBeenCalledWith(
      1,
      expect.objectContaining({
        status: 'REJECTED',
        reviewerId: staffUser.id,
      }),
    );
    expect(result).toEqual(rejectedSuggestion);
  });
});
