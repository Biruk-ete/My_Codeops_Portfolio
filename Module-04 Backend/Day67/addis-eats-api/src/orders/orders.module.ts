import { forwardRef, Module } from '@nestjs/common';
import { OrdersController } from './orders.controller';
import { OrderService } from './order.service';
import { InMemoryOrderRepository, ORDER_REPOSITORY } from './order.repository';
import { seedOrders } from './seed-orders';
import { OrderPolicy } from '../common/policies/order.policy';
import { OrderPolicyGuard } from './order-policy.guard';
import { RestaurantsModule } from '../restaurants/restaurants.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { OrdersGateway } from './orders.gateway';
import { AuthModule } from '../auth/auth.module';
import { DishesModule } from '../dishes/dishes.module';
import { AiModule } from '../common/ai/ai.module';

@Module({
  imports: [
    forwardRef(() => RestaurantsModule),
    forwardRef(() => DishesModule),
    NotificationsModule,
    AuthModule,
    AiModule,
  ],
  controllers: [OrdersController],
  providers: [
    OrderPolicyGuard,
    OrderService,
    OrderPolicy,
    OrdersGateway,
    {
      provide: ORDER_REPOSITORY,
      useFactory: () => new InMemoryOrderRepository(seedOrders),
    },
  ],
  exports: [OrderService, OrderPolicy],
})
export class OrdersModule {}
