import { forwardRef, Module } from '@nestjs/common';
import { OrdersController } from './orders.controller';
import { OrderService } from './order.service';
import { InMemoryOrderRepository, ORDER_REPOSITORY } from './order.repository';
import { seedOrders } from './seed-orders';
import { OrderPolicy } from '../common/policies/order.policy';
import { OrderPolicyGuard } from './order-policy.guard';
import { RestaurantsModule } from '../restaurants/restaurants.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [forwardRef(() => RestaurantsModule), NotificationsModule],
  controllers: [OrdersController],
  providers: [
    OrderPolicyGuard,
    OrderService,
    OrderPolicy,
    {
      provide: ORDER_REPOSITORY,
      useFactory: () => new InMemoryOrderRepository(seedOrders),
    },
  ],
  exports: [OrderService, OrderPolicy],
})
export class OrdersModule {}
