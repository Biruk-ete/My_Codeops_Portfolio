import { Module } from '@nestjs/common';

import { RestaurantsService } from './restaurants.service';
import { StorageModule } from '../storage/storage.module';
import { RestaurantImageOwnershipGuard } from './guards/restaurant-image-ownership.guard';
import {
  RESTAURANT_REPOSITORY,
  InMemoryRestaurantRepository,
} from './restaurant.repository';

@Module({
  imports: [StorageModule],
  providers: [
    RestaurantsService,
    RestaurantImageOwnershipGuard,
    {
      provide: RESTAURANT_REPOSITORY,
      useClass: InMemoryRestaurantRepository,
    },
  ],
  exports: [
    RESTAURANT_REPOSITORY,
    RestaurantsService,
    RestaurantImageOwnershipGuard,
  ],
})
export class RestaurantsModule {}