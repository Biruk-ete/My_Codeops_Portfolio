
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { LoggerModule } from 'nestjs-pino';
import { BullModule } from '@nestjs/bullmq';
import { ScheduleModule } from '@nestjs/schedule';

import { AppController } from './app.controller';
import { AppService } from './app.service';
import { OrdersModule } from './orders/orders.module';
import { RestaurantsModule } from './restaurants/restaurants.module';
import { RestaurantsApiModule } from './restaurants/restaurants-api.module';
import { DishesModule } from './dishes/dishes.module';
import { PaymentsModule } from './payments/payments.module';
import { AuthModule } from './auth/auth.module';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { RequestIdMiddleware } from './common/middleware/request-id.middleware';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { RolesGuard } from './common/guards/roles.guard';
import { TimeoutInterceptor } from './common/interceptors/timeout.interceptor';
import { EventLoopMonitorService } from './common/monitoring/event-loop-monitor.service';
import { CsvWorkerService } from './common/workers/csv-worker.service';
import { HealthController } from './health/health.controller';
import { AiModule } from './common/ai/ai.module';
import { SupportModule } from './support/support.module';
import { MaintenanceModule } from './maintenance/maintenance.module';
import { validateEnvironment } from './config/env.validation';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnvironment,
    }),
    EventEmitterModule.forRoot(),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        pinoHttp: {
          level: configService.get<string>('LOG_LEVEL', 'info'),
          genReqId: (req: { headers: Record<string, unknown> }) =>
            req.headers['x-request-id'] as string,
          redact: {
            paths: [
              'req.headers.authorization',
              'req.body.password',
              'req.body.refreshToken',
              'req.body.passwordHash',
              'req.body.refreshTokenHash',
              '*.passwordHash',
              '*.refreshTokenHash',
              'req.body.telebirrPhone',
              '*.phone',
              'req.user.passwordHash',
              'req.user.refreshTokenHash',
            ],
            censor: '[redacted]',
          },
          transport:
            configService.get<string>('NODE_ENV') === 'development'
              ? { target: 'pino-pretty' }
              : undefined,
        },
      }),
    }),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        connection: {
          host: configService.get<string>('REDIS_HOST', 'localhost'),
          port: Number(configService.get<string>('REDIS_PORT', '6379')),
        },
      }),
    }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([
      {
        name: 'default',
        ttl: 60_000,
        limit: 300,
      },
    ]),
    AiModule,
    SupportModule,
    OrdersModule,
    RestaurantsModule,
    RestaurantsApiModule,
    AuthModule,
    DishesModule,
    PaymentsModule,
    MaintenanceModule,
  ],
  controllers: [AppController, HealthController],
  providers: [
    AppService,
    EventLoopMonitorService,
    CsvWorkerService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: LoggingInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: TimeoutInterceptor,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestIdMiddleware).forRoutes('{*path}');
  }
}
