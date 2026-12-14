# Addis Eats API — Architecture Design

**Document:** `docs/DESIGN.md`  
**Project:** Addis Eats API  
**Baseline:** Day 71  
**Status:** Current architecture and planned improvements

## 1. Purpose and Scope

The Addis Eats API provides backend services for a food delivery platform. It supports user authentication, restaurant and dish management, order creation and status updates, image uploads, support messages, asynchronous processing, and role-based access control. The application is built with NestJS and uses JWT authentication, in-memory repositories, Redis/BullMQ for background jobs, and WebSocket events for order-related communication.

**Out of scope:** This design does not claim that the application is production-ready. Persistent database integration, distributed API deployment, distributed WebSocket communication, and complete API test coverage remain outstanding. Payment processing is also outside the implemented business functionality because `PaymentsModule` is currently an empty placeholder.

## 2. Data Model and Business Rules

### 2.1 Logical ER diagram

The diagram below represents the intended logical data model. `OrderLine` is a proposed separate entity; the current implementation stores dish name and price snapshots inside `Order.dishes`.

```mermaid
erDiagram
    USER ||--o{ ORDER : places
    USER ||--o{ SUPPORT_MESSAGE : creates
    RESTAURANT ||--o{ DISH : offers
    RESTAURANT ||--o{ ORDER : receives
    ORDER ||--|{ ORDER_LINE : contains
    DISH ||--o{ ORDER_LINE : references

    USER {
        string id PK
        string email UK
        string passwordHash
        string roles
        int restaurantId FK
    }

    RESTAURANT {
        int id PK
        string name
        string area
        boolean isOpen
    }

    DISH {
        int id PK
        int restaurantId FK
        string name
        int priceSantim
    }

    ORDER {
        int id PK
        string customerId FK
        int restaurantId FK
        string courierId FK
        string status
        int totalSantim
    }

    ORDER_LINE {
        int id PK
        int orderId FK
        int dishId FK
        string dishNameSnapshot
        int unitPriceSantim
        int quantity
    }

    SUPPORT_MESSAGE {
        string id PK
        string customerId FK
        string message
        string status
        string classification
    }
```

### 2.2 Data model and implementation notes

- Users have roles that determine access to customer, restaurant, courier, and staff functionality.
- Restaurants own dishes and receive customer orders.
- Orders associate a customer with a restaurant and may also reference an assigned courier.
- Order items preserve dish names and unit prices as snapshots so historical orders can retain the values used at purchase time.
- Support messages belong to customers and may receive a classification through asynchronous processing.
- The diagram is a logical relational target, not a claim that these entities and foreign-key constraints are already implemented in a database.
- Current business repositories are in-memory implementations. A future PostgreSQL design should introduce migrations, relational constraints, and a normalized order-item entity.

### 2.3 Order status machine

The `ALLOWED_TRANSITIONS` map in `src/orders/order.service.ts` defines five permitted status transitions. `refused` and `delivered` are terminal states.

| Current status | Next status  | Meaning                                |
| -------------- | ------------ | -------------------------------------- |
| `pending`      | `confirmed`  | Restaurant accepts the order.          |
| `pending`      | `refused`    | Restaurant refuses the order.          |
| `confirmed`    | `preparing`  | Restaurant starts preparing the order. |
| `preparing`    | `on_the_way` | Order is handed over for delivery.     |
| `on_the_way`   | `delivered`  | Courier completes delivery.            |

No other transitions are permitted by the service. Both `refused` and `delivered` are terminal states.

## 3. API Contract

Versioned feature-controller routes use the `/api/v1` base path. The root application endpoint `/` is unversioned. Responses use JSON unless an endpoint accepts multipart file uploads.

The table records controller behavior. Runtime success codes take precedence over Swagger annotations where they differ.

| Route                                                   | Method | Authentication                              | Success | Refusals                     |
| ------------------------------------------------------- | ------ | ------------------------------------------- | ------- | ---------------------------- |
| `/`                                                     | GET    | Authenticated                               | 200     | 401                          |
| `/auth/register`                                        | POST   | Public; throttled                           | 201     | 400, 409, 429                |
| `/auth/login`                                           | POST   | Public; throttled                           | 200     | 400, 401, 429                |
| `/auth/refresh`                                         | POST   | Public; throttled                           | 200     | 400, 401, 429                |
| `/auth/me`                                              | GET    | Authenticated                               | 200     | 401                          |
| `/dishes`                                               | GET    | Public                                      | 200     | 400                          |
| `/dishes/:id`                                           | GET    | Public                                      | 200     | 400, 404                     |
| `/dishes/description-suggestions/pending`               | GET    | Staff                                       | 200     | 401, 403                     |
| `/dishes/description-suggestions/:suggestionId/approve` | POST   | Staff                                       | 201     | 400, 401, 403, 404           |
| `/dishes/description-suggestions/:suggestionId/reject`  | POST   | Staff                                       | 201     | 400, 401, 403, 404           |
| `/dishes`                                               | POST   | Restaurant                                  | 201     | 400, 401, 403, 404           |
| `/dishes/:id/image`                                     | POST   | Restaurant or staff; ownership guard        | 201     | 400, 401, 403, 404, 413, 422 |
| `/dishes/:id`                                           | PATCH  | Restaurant                                  | 200     | 400, 401, 403, 404           |
| `/dishes/:id`                                           | DELETE | Restaurant                                  | 200     | 400, 401, 403, 404           |
| `/health`                                               | GET    | Public                                      | 200     | —                            |
| `/health/block`                                         | GET    | Public                                      | 200     | —                            |
| `/health/csv-worker`                                    | GET    | Public                                      | 200     | —                            |
| `/orders`                                               | GET    | Authenticated; role-filtered                | 200     | 400, 401                     |
| `/orders/:id`                                           | GET    | Authenticated; order policy                 | 200     | 401, 404                     |
| `/orders/:id/status`                                    | PATCH  | Authenticated; order policy                 | 200     | 400, 401, 403, 404, 409      |
| `/orders/:id`                                           | DELETE | Staff                                       | 204     | 401, 403, 404                |
| `/orders`                                               | POST   | Customer                                    | 201     | 400, 401, 403                |
| `/restaurants`                                          | GET    | Public                                      | 200     | 400                          |
| `/restaurants/:id`                                      | GET    | Public                                      | 200     | 400, 404                     |
| `/restaurants/:id/dishes`                               | GET    | Public                                      | 200     | 400, 404                     |
| `/restaurants/:id/orders`                               | GET    | Restaurant or staff; ownership checked      | 200     | 400, 401, 403, 404           |
| `/restaurants`                                          | POST   | Authenticated; no explicit role restriction | 201     | 400, 401                     |
| `/restaurants/:id/image`                                | POST   | Restaurant or staff; ownership guard        | 201     | 400, 401, 403, 404, 413, 422 |
| `/support-messages`                                     | POST   | Customer                                    | 201     | 400, 401, 403                |
| `/support-messages/:id`                                 | GET    | Customer; owner checked                     | 200     | 401, 403, 404                |

**Contract notes:**

- Collection endpoints use the `Page<T>` response structure: `items`, `total`, `limit`, and `offset`.
- Pagination defaults to `limit=20` and `offset=0`; maximum limit is 50.
- Query filtering and sorting follow `docs/api-standard.md`.
- The global validation pipe rejects unknown body properties and transforms DTO values where configured.
- Error responses use `statusCode`, `message`, `path`, `timestamp`, and `requestId`.
- Payment declines map to 402; invalid order transitions map to 409.
- Inaccessible orders are concealed with 404 for read operations.
- Image uploads are limited to 2 MB and accept JPEG, PNG, or WebP.
- There is currently no logout endpoint.

## 4. Architecture and Module Structure

### 4.1 Four logical layers

```mermaid
flowchart TB
    P["Presentation Layer<br/>REST controllers, DTOs, validation,<br/>WebSocket gateway"]
    A["Application Layer<br/>Services, guards, policies,<br/>event handlers, processors"]
    D["Domain Layer<br/>Business types, invariants,<br/>status rules, domain errors"]
    I["Infrastructure Layer<br/>Repositories, Redis/BullMQ,<br/>AI, file storage, logging, config"]

    P --> A
    A --> D
    A --> I
```

These are logical architecture layers, not separate NestJS modules.

### 4.2 Module dependency overview

The application uses `AppModule` as its root module. It directly imports the feature modules and configures shared infrastructure. Feature modules declare their own dependencies through NestJS module metadata.

```mermaid
flowchart TB
    APP["AppModule"]

    subgraph INFRA["Global infrastructure configuration"]
        CONFIG["ConfigModule"]
        LOGGER["LoggerModule"]
        EVENTS["EventEmitterModule"]
        QUEUES["BullModule"]
        SCHEDULE["ScheduleModule"]
        THROTTLE["ThrottlerModule"]
    end

    subgraph ROOT["Direct feature imports"]
        AUTH["AuthModule"]
        ORDERS["OrdersModule"]
        REST["RestaurantsModule"]
        RESTAPI["RestaurantsApiModule"]
        DISHES["DishesModule"]
        PAYMENTS["PaymentsModule"]
        AI["AiModule"]
        SUPPORT["SupportModule"]
        MAINT["MaintenanceModule"]
    end

    APP --> INFRA
    APP --> ROOT

    subgraph SHARED["Shared and nested modules"]
        USERS["UsersModule"]
        NOTIFY["NotificationsModule"]
        STORAGE["StorageModule"]
    end

    AUTH --> USERS
    ORDERS --> REST
    ORDERS --> DISHES
    ORDERS --> NOTIFY
    ORDERS --> USERS
    ORDERS --> AUTH
    ORDERS --> AI

    RESTAPI --> REST
    RESTAPI --> DISHES
    RESTAPI --> ORDERS
    RESTAPI --> STORAGE

    DISHES --> REST
    DISHES --> STORAGE
    REST --> STORAGE
    MAINT --> DISHES
    MAINT --> REST
    MAINT --> STORAGE

    NOTIFY --> USERS
    SUPPORT --> AI

    classDef root fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef shared fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef infra fill:#f3f4f6,stroke:#6b7280,color:#374151

    class APP,AUTH,ORDERS,REST,RESTAPI,DISHES,PAYMENTS,AI,SUPPORT,MAINT root
    class USERS,NOTIFY,STORAGE shared
    class CONFIG,LOGGER,EVENTS,QUEUES,SCHEDULE,THROTTLE infra
```

**Dependency notes:**

- `AppModule` directly imports nine feature modules and configures global infrastructure.
- `AuthModule` uses `UsersModule` for user repository access.
- `OrdersModule` integrates restaurants, dishes, notifications, users, authentication, and AI services.
- `RestaurantsApiModule` combines the restaurant, dish, order, and storage modules to expose restaurant-related endpoints.
- `DishesModule` and `RestaurantsModule` share storage functionality.
- `MaintenanceModule` uses dish, restaurant, and storage services for scheduled maintenance tasks.
- `SupportModule` uses `AiModule` for support-message classification.
- `NotificationsModule` uses `UsersModule`.
- `PaymentsModule` is currently an empty module and has no declared dependencies.

The diagram represents declared NestJS module imports, not every provider-level dependency or runtime interaction. Infrastructure configuration is shown separately from feature-module dependencies.

### 4.3 Order processing and asynchronous notifications

Order creation uses synchronous application logic followed by event-driven WebSocket updates and background email processing.

```mermaid
flowchart TD
    CUSTOMER["Customer"]
    CONTROLLER["OrdersController"]
    SERVICE["OrderService"]
    REPOSITORY[("Order Repository")]
    EVENTS["EventEmitter"]
    GATEWAY["OrdersGateway"]
    NOTIFICATIONS["NotificationsService"]
    QUEUE[("BullMQ notifications queue")]
    WORKER["NotificationProcessor"]
    DATA["User, Restaurant and Order repositories"]
    MAILER["MailerService"]

    CUSTOMER -->|"POST /orders"| CONTROLLER
    CONTROLLER --> SERVICE
    SERVICE -->|"Validate restaurant and calculate total"| SERVICE
    SERVICE -->|"Save pending order"| REPOSITORY
    SERVICE -->|"Emit ORDER_CREATED"| EVENTS

    EVENTS -->|"@OnEvent(ORDER_CREATED)"| GATEWAY
    GATEWAY -->|"Broadcast order.created"| CUSTOMER

    SERVICE -->|"orderPlaced()"| NOTIFICATIONS
    NOTIFICATIONS -->|"Add order-confirmation job"| QUEUE
    QUEUE --> WORKER
    WORKER -->|"Load order, customer and restaurant"| DATA
    DATA --> WORKER
    WORKER -->|"Send confirmation email"| MAILER

    SERVICE -->|"Status update"| EVENTS
    EVENTS -->|"ORDER_STATUS_CHANGED"| GATEWAY
    GATEWAY -->|"Broadcast to order room"| CUSTOMER
```

**Processing responsibilities:**

- `OrderService` creates orders, calculates totals, persists them through the repository, and emits domain events.
- `OrdersGateway` listens for `ORDER_CREATED` and `ORDER_STATUS_CHANGED` and broadcasts real-time updates to connected WebSocket clients.
- `NotificationsService` adds an `order-confirmation` job to the BullMQ `notifications` queue.
- `NotificationProcessor` processes the job, retrieves the required order and customer data, builds the confirmation email, and sends it through `MailerService`.
- Notification jobs use up to five attempts with exponential backoff starting at two seconds.
- Redis-based locking and notification status tracking provide protection against duplicate email processing.
- Failed notification jobs are retained for inspection; completed jobs are retained up to the configured limit.

**Reliability consideration:** Order persistence and notification queue submission are separate operations. The current implementation does not demonstrate a transactional outbox, so a failure between these operations can leave an order saved without its confirmation job being queued.

## 5. Cross-Cutting Concerns

| Concern                          | Current implementation                                                                                     |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Configuration                    | Global ConfigModule with environment validation; environment values are accessed through ConfigService.    |
| Authentication and authorization | JWT authentication, role-based guards, and order ownership policies.                                       |
| Validation                       | Global ValidationPipe with DTO validation and strict rejection of unknown body properties.                 |
| Error handling                   | Global exception filter standardizes errors and maps business exceptions to HTTP status codes.             |
| Logging and tracing              | Pino structured logging and request IDs; sensitive fields are redacted.                                    |
| Rate limiting                    | Global throttling with stricter limits on selected authentication routes.                                  |
| Background processing            | BullMQ and Redis process support triage and maintenance jobs with retry policies.                          |
| Observability and reliability    | Health endpoints, request logging, timeout handling, and graceful shutdown support operational monitoring. |

## 6. Architecture Decision Records

### ADR-001: NestJS modular monolith

- **Context:** The API contains several related business domains.
- **Decision:** Keep one NestJS application organized into feature modules.
- **Consequence:** Deployment remains simple, but module boundaries must be maintained.
- **Status:** Accepted.

### ADR-002: JWT authentication

- **Context:** Customers, restaurant users, couriers, and staff require different access permissions.
- **Decision:** Use JWT authentication with role-based guards and resource ownership policies.
- **Consequence:** Stateless access-token validation is supported, but token revocation requires additional handling.
- **Status:** Accepted.

### ADR-003: Redis and BullMQ for background work

- **Context:** Support triage and maintenance tasks should not block HTTP requests.
- **Decision:** Use BullMQ with Redis for asynchronous processing and retries.
- **Consequence:** Workers can retry failed jobs, but Redis availability becomes an infrastructure dependency.
- **Status:** Accepted.

### ADR-004: In-memory repositories for the training implementation

- **Context:** The project initially prioritized learning API architecture and business logic without introducing database persistence immediately.
- **Decision:** Use in-memory repositories for the current training implementation.
- **Consequence:** Data is lost on restart and multiple API instances cannot share application state. The planned replacement is PostgreSQL with TypeORM migrations, relational constraints, and a normalized `OrderLine` entity. This requires additional setup but supports persistent data and transactional order creation.
- **Status:** Temporary; replace with persistent storage.

### ADR-005: Separate restaurant business logic from REST composition

- **Context:** Restaurant functionality is used by several feature modules.
- **Decision:** Keep business logic in RestaurantsModule and REST controllers in RestaurantsApiModule.
- **Consequence:** The separation reduces circular dependencies but introduces an additional module boundary.
- **Status:** Accepted.

## 7. Known Divergences and Prioritized Gaps

The following list consolidates known implementation gaps and differences between the intended architecture, API documentation, and current implementation. Evidence dates indicate when the gap was recorded or verified; they do not necessarily indicate when it first originated.

| Priority | Evidence date | Gap or divergence                                                     | Current impact                                                                                            | Planned resolution                                                                 |
| -------- | ------------- | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| High     | 2026-12-12    | In-memory business repositories                                       | Users, restaurants, dishes, and orders are not persistent; data is lost on restart.                       | Day 72: introduce PostgreSQL persistence, migrations, and integration tests.       |
| High     | 2026-12-12    | No shared persistence across API instances                            | Multiple instances cannot safely share in-memory business state.                                          | Day 72: use a shared database before horizontal scaling.                           |
| High     | 2026-12-14    | OrderLine is not a separate entity                                    | Order dish details are embedded in the order rather than represented as normalized relational records.    | Day 72: introduce OrderLine and preserve order-item price/name snapshots.          |
| Medium   | 2026-12-12    | No Socket.IO Redis adapter                                            | WebSocket events are not distributed across multiple API instances.                                       | Day 73: configure a Redis adapter and test multi-instance delivery.                |
| Medium   | 2026-12-12    | API integration coverage is incomplete                                | Existing Newman checks cover only part of the API contract and role/validation scenarios.                 | Day 73: expand the collection and automate API tests.                              |
| Medium   | 2026-12-12    | Seed script uses separate in-memory repositories                      | Seeded data may not represent the state of the running application.                                       | Day 72: redesign seeding around the shared persistent database.                    |
| Medium   | 2026-12-12    | PaymentsModule is empty                                               | Payment functionality is not implemented in the module structure.                                         | Day 74: define payment boundaries and implement the required provider integration. |
| Medium   | 2026-12-14    | Dish DELETE response documentation differs from runtime behavior      | Swagger documents 204, but the controller does not override NestJS's default DELETE response code of 200. | Day 73: align the Swagger decorator and runtime response behavior.                 |
| Low      | 2026-12-14    | Restaurant and dish collection response documentation is inconsistent | Some Swagger declarations describe arrays while services return paginated Page objects.                   | Day 73: align Swagger response schemas with actual pagination envelopes.           |
| Low      | 2026-12-12    | No logout endpoint                                                    | Clients cannot explicitly request logout through the current API contract.                                | Day 74: define refresh-token revocation and logout behavior.                       |

**Scope note:** These gaps describe the current implementation and planned improvements. Target days are planned milestones, not claims that the work has already been completed.
