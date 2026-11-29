import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Request } from 'express';
import type { AuthenticatedUser } from '../../auth/auth.types';
import { RestaurantsService } from '../restaurants.service';

interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

@Injectable()
export class RestaurantImageOwnershipGuard implements CanActivate {
  constructor(private readonly restaurantsService: RestaurantsService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();

    const restaurantId = Number(request.params.id);
    const user = request.user;

    if (!Number.isInteger(restaurantId) || restaurantId <= 0) {
      throw new BadRequestException('Invalid restaurant ID');
    }

    if (!user) {
      throw new NotFoundException('Restaurant not found');
    }

    const restaurant = this.restaurantsService.findOne(restaurantId);

    if (user.roles.includes('staff')) {
      return true;
    }

    if (
      !user.roles.includes('restaurant') ||
      user.restaurantId !== restaurant.id
    ) {
      throw new NotFoundException('Restaurant not found');
    }

    return true;
  }
}
