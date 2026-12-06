import { forwardRef, Module } from '@nestjs/common';
import { DishesController } from './dishes.controller';
import { DishesService } from './dishes.service';
import { DISH_REPOSITORY, InMemoryDishRepository } from './dish.repository';
import { RestaurantsModule } from '../restaurants/restaurants.module';
import { StorageModule } from '../storage/storage.module';
import { DishImageOwnershipGuard } from './guards/dish-image-ownership.guard';

@Module({
  imports: [forwardRef(() => RestaurantsModule), StorageModule],
  controllers: [DishesController],
  providers: [
    DishesService,
    DishImageOwnershipGuard,
    {
      provide: DISH_REPOSITORY,
      useClass: InMemoryDishRepository,
    },
  ],
  exports: [DishesService],
})
export class DishesModule {}
