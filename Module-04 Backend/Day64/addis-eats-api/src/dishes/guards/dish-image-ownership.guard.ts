import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Request } from 'express';
import type { AuthenticatedUser } from '../../auth/auth.types';
import { DishesService } from '../dishes.service';

interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

@Injectable()
export class DishImageOwnershipGuard implements CanActivate {
  constructor(private readonly dishesService: DishesService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();

    const dishId = Number(request.params.id);
    const user = request.user;

    if (!Number.isInteger(dishId) || dishId <= 0) {
      throw new BadRequestException('Invalid dish ID');
    }

    if (!user) {
      throw new NotFoundException('Dish not found');
    }

    const dish = this.dishesService.findOne(dishId);

    if (user.roles.includes('staff')) {
      return true;
    }

    if (
      !user.roles.includes('restaurant') ||
      user.restaurantId !== dish.restaurantId
    ) {
      throw new NotFoundException('Dish not found');
    }

    return true;
  }
}
