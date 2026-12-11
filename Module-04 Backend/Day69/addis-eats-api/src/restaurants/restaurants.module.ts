import { forwardRef, Module } from '@nestjs/common';
import { RestaurantsController } from './restaurants.controller';
import { RestaurantsService } from './restaurants.service';
import { DishesModule } from '../dishes/dishes.module';
import { OrdersModule } from '../orders/orders.module';
import { StorageModule } from '../storage/storage.module';
import { RestaurantImageOwnershipGuard } from './guards/restaurant-image-ownership.guard';
import {
  RESTAURANT_REPOSITORY,
  InMemoryRestaurantRepository,
} from './restaurant.repository';

@Module({
  imports: [
    forwardRef(() => DishesModule),
    forwardRef(() => OrdersModule),
    StorageModule,
  ],
  controllers: [RestaurantsController],
  providers: [
    RestaurantsService,
    RestaurantImageOwnershipGuard,
    {
      provide: RESTAURANT_REPOSITORY,
      useClass: InMemoryRestaurantRepository,
    },
  ],
  exports: [RESTAURANT_REPOSITORY, RestaurantsService],
})
export class RestaurantsModule {}
