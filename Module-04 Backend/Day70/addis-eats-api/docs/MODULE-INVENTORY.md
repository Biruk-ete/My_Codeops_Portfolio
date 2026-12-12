# Day 70 — Module Inventory

## 1. Application Overview

The Addis Eats API uses NestJS modules to organize business features, infrastructure, and shared services.

The application has 12 feature modules and one root module (`AppModule`).

## 2. Module Inventory

| Module | Main responsibility | Important dependencies |
|---|---|---|
| AppModule | Application composition, global configuration, guards, interceptors, middleware | All feature modules |
| AuthModule | JWT authentication and Passport strategy | UsersModule |
| AiModule | AI provider selection and support triage | Global ConfigService and logger |
| DishesModule | Dish management, descriptions, image ownership | RestaurantsModule, StorageModule |
| MaintenanceModule | Scheduled maintenance and cleanup jobs | DishesModule, RestaurantsModule, StorageModule, BullMQ |
| NotificationsModule | Notification services and email processing | UsersModule, BullMQ |
| OrdersModule | Order lifecycle, policies, WebSocket gateway, notifications | RestaurantsModule, DishesModule, NotificationsModule, UsersModule, AuthModule, AiModule |
| PaymentsModule | Reserved for payment functionality | None; currently empty |
| RestaurantsModule | Restaurant business logic and repository | StorageModule |
| RestaurantsApiModule | Restaurant REST controller composition | RestaurantsModule, DishesModule, OrdersModule, StorageModule |
| StorageModule | Local file storage and image processing | None |
| SupportModule | Support requests and AI classification | AiModule, BullMQ |
| UsersModule | User repository and seed users | None |

## 3. Shared Infrastructure

The root `AppModule` configures the following infrastructure:

- **ConfigModule:** Global application configuration and environment validation.
- **LoggerModule:** Structured HTTP logging using Pino.
- **BullModule:** Redis connection and background job infrastructure.
- **EventEmitterModule:** Application event handling.
- **ScheduleModule:** Scheduled task registration.
- **ThrottlerModule:** Request rate limiting.
- **Global guards:** ThrottlerGuard, JwtAuthGuard, and RolesGuard.
- **Global interceptors:** LoggingInterceptor and TimeoutInterceptor.
- **Request middleware:** RequestIdMiddleware.

## 4. Architectural Notes

### Restaurant module separation

`RestaurantsModule` contains restaurant business logic and repository providers.

`RestaurantsApiModule` owns the restaurant REST controller and composes the restaurant, dish, order, and storage modules.

This separation helps avoid circular module dependencies.

### Shared dependencies

- `UsersModule` provides the user repository to authentication, orders, and notifications.
- `RestaurantsModule` provides restaurant services and its repository to dependent modules.
- `StorageModule` provides storage and image-processing services.
- `AiModule` provides AI functionality to orders and support.

### Current limitations

- `PaymentsModule` is an empty placeholder.
- Business repositories currently use in-memory storage.
- The application is designed for a single API instance.

## 5. Conclusion

The module structure separates the main business domains and shared infrastructure. The root module composes these modules, while feature modules declare their dependencies and exported providers.

The architecture also separates restaurant business logic from its REST controller composition to reduce circular dependencies.