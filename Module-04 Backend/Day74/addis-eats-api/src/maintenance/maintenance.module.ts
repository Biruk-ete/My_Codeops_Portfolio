import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';

import { DishesModule } from '../dishes/dishes.module';
import { RestaurantsModule } from '../restaurants/restaurants.module';
import { StorageModule } from '../storage/storage.module';
import { MaintenanceProcessor } from './maintenance.processor';
import { MaintenanceScheduler } from './maintenance.scheduler';

@Module({
  imports: [
    BullModule.registerQueue({
      name: 'maintenance',
    }),
    DishesModule,
    RestaurantsModule,
    StorageModule,
  ],
  providers: [MaintenanceScheduler, MaintenanceProcessor],
})
export class MaintenanceModule {}
