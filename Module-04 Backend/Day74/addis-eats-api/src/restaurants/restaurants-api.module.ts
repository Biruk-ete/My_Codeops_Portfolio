
import { Module } from '@nestjs/common';

import { RestaurantsController } from './restaurants.controller';
import { RestaurantsModule } from './restaurants.module';
import { RestaurantImageOwnershipGuard } from './guards/restaurant-image-ownership.guard';
import { DishesModule } from '../dishes/dishes.module';
import { OrdersModule } from '../orders/orders.module';
import { StorageModule } from '../storage/storage.module';

@Module({
  imports: [
    RestaurantsModule,
    DishesModule,
    OrdersModule,
    StorageModule,
  ],
  controllers: [RestaurantsController],
  providers: [RestaurantImageOwnershipGuard],
})
export class RestaurantsApiModule {}
