import { Module } from '@nestjs/common';

import { DishesController } from './dishes.controller';
import { DishesService } from './dishes.service';
import { DishPolicy } from './dish.policy';
import { DISH_REPOSITORY, InMemoryDishRepository } from './dish.repository';
import {
  DISH_DESCRIPTION_REPOSITORY,
  InMemoryDishDescriptionRepository,
} from './dish-description.repository';
import { DishDescriptionCache } from './dish-description.cache';
import { RestaurantsModule } from '../restaurants/restaurants.module';
import { StorageModule } from '../storage/storage.module';
import { DishImageOwnershipGuard } from './guards/dish-image-ownership.guard';

@Module({
  imports: [RestaurantsModule, StorageModule],
  controllers: [DishesController],
  providers: [
    DishesService,
    DishPolicy,
    DishDescriptionCache,
    DishImageOwnershipGuard,
    { provide: DISH_REPOSITORY, useClass: InMemoryDishRepository },
    {
      provide: DISH_DESCRIPTION_REPOSITORY,
      useClass: InMemoryDishDescriptionRepository,
    },
  ],
  exports: [DishesService, DishDescriptionCache, DISH_REPOSITORY],
})
export class DishesModule {}
