import { Module } from '@nestjs/common';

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
import { UsersModule } from '../users/users.module';
import { NotificationProcessor } from './processors/notification.processor';
import { OrderStatusNotificationListener } from './order-status-notification.listener';

@Module({
  imports: [
    RestaurantsModule,
    DishesModule,
    NotificationsModule,
    UsersModule,
    AuthModule,
    AiModule,
  ],
  controllers: [OrdersController],
  providers: [
    OrderPolicyGuard,
    OrderService,
    OrderPolicy,
    OrdersGateway,
    NotificationProcessor,
    OrderStatusNotificationListener,
    {
      provide: ORDER_REPOSITORY,
      useFactory: () => new InMemoryOrderRepository(seedOrders),
    },
  ],
  exports: [OrderService, OrderPolicy, ORDER_REPOSITORY],
})
export class OrdersModule {}
