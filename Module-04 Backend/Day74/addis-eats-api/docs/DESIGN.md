# Addis Eats API — Architecture Design

**Document:** `docs/DESIGN.md`

**Project:** Addis Eats API

**Baseline:** Day 74

**Status:** Current architecture and implementation limitations

## 1. Purpose and Scope

The Addis Eats API provides backend services for a food delivery platform. It supports user authentication, restaurant and dish management, order creation and status updates, image uploads, support messages, asynchronous processing, and role-based access control.

The application is built with NestJS and uses JWT authentication, in-memory repositories, Redis/BullMQ for background jobs, and Socket.IO for order-related real-time communication. A Redis adapter supports cross-instance WebSocket event communication.

**Scope limitations:** This design does not claim that the application is production-ready. Persistent database integration, shared business data across API instances, complete API integration coverage, and payment processing remain outside the implemented functionality. `PaymentsModule` is currently an empty placeholder.

The current implementation uses in-memory business repositories. Redis supports queue processing and distributed WebSocket communication, but it does not provide persistent or shared business data.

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

The `TRANSITIONS` object in `src/orders/order.transitions.ts` is the single source of truth for permitted status changes. It defines five unique status pairs and six role-specific permissions.

| Current status | Next status  | Authorized role(s)     | Meaning                                            |
| -------------- | ------------ | ---------------------- | -------------------------------------------------- |
| `pending`      | `preparing`  | Restaurant             | Restaurant accepts the order.                      |
| `pending`      | `cancelled`  | Customer or restaurant | Customer cancels, or restaurant refuses the order. |
| `preparing`    | `on_the_way` | Courier                | Courier collects the order.                        |
| `preparing`    | `cancelled`  | Restaurant             | Restaurant cancels the order.                      |
| `on_the_way`   | `delivered`  | Courier                | Courier completes delivery.                        |

The five unique status pairs produce a 25-case transition matrix (five current statuses multiplied by five possible target statuses). The `pending` to `cancelled` pair has two authorized roles, giving six role-specific permissions in total.

`OrderService` validates status changes against `TRANSITIONS` and rejects invalid transitions with a conflict error (HTTP 409). `OrderPolicy` enforces the role and resource-ownership rules. Staff users bypass the role-specific transition check.

Both `delivered` and `cancelled` are terminal states. No further status transitions are permitted from either state.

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
| `/auth/logout`                                          | POST   | Authenticated                               | 200     | 401                          |
| `/dishes`                                               | GET    | Public                                      | 200     | 400                          |
| `/dishes/:id`                                           | GET    | Public                                      | 200     | 400, 404                     |
| `/dishes/description-suggestions/pending`               | GET    | Staff                                       | 200     | 401, 403                     |
| `/dishes/description-suggestions/:suggestionId/approve` | POST   | Staff                                       | 201     | 400, 401, 403, 404           |
| `/dishes/description-suggestions/:suggestionId/reject`  | POST   | Staff                                       | 201     | 400, 401, 403, 404           |
| `/dishes`                                               | POST   | Restaurant                                  | 201     | 400, 401, 403, 404           |
| `/dishes/:id/image`                                     | POST   | Restaurant or staff; ownership guard        | 201     | 400, 401, 403, 404, 413, 422 |
| `/dishes/:id`                                           | PATCH  | Restaurant or staff; DishPolicy             | 200     | 400, 401, 403, 404           |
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

- All collection endpoints return the `Page<T>` response structure: `items`, `total`, `limit`, and `offset`.
- `GET /restaurants/:id/dishes` verifies that the restaurant exists before returning its paginated dishes.
- Pagination defaults to `limit=20` and `offset=0`; maximum limit is 50.
- Query filtering and sorting follow `docs/api-standard.md`.
- The global validation pipe rejects unknown body properties and transforms DTO values where configured.
- Error responses use `statusCode`, `message`, `path`, `timestamp`, and `requestId`.
- Payment declines map to 402; invalid order transitions map to 409.
- Inaccessible orders are concealed with 404 for read operations.
- Image uploads are limited to 2 MB and accept JPEG, PNG, or WebP.
- `POST /auth/logout` clears the authenticated user's stored refresh-token hash. The current access token remains valid until it expires (15 minutes maximum).
- Each user has one stored refresh-token hash, so logging out invalidates refresh-token use on other devices too. The client should discard both its access and refresh tokens.

### 3.1 OpenAPI specification

Swagger documentation is available in development at `/docs`.

The OpenAPI specification is generated from the NestJS application and exported to the project-root `openapi.json` file during development startup.

The Day74 export was verified with:

- 25 distinct OpenAPI paths.
- 31 documented method/path operations.
- All 10 unique method/path combinations in the current Postman collection matched documented OpenAPI operations.

This comparison confirms documentation coverage for the current Postman collection. It does not establish automated integration-test coverage for all documented operations.

## 4. Architecture and Module Structure

### 4.1 Four logical layers

```mermaid
flowchart TB
    P["Presentation Layer<br/>REST controllers, DTOs, validation,<br/>WebSocket Gateway"]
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

    subgraph ROOT["Feature modules"]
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
```

**Dependency notes:**

- `AppModule` imports the feature modules and configures global infrastructure.
- `AuthModule` uses `UsersModule` for user repository access.
- `OrdersModule` integrates restaurants, dishes, notifications, users, authentication, and AI services.
- `RestaurantsApiModule` combines the restaurant, dish, order, and storage modules to expose restaurant-related endpoints.
- `DishesModule` and `RestaurantsModule` share storage functionality.
- `MaintenanceModule` uses dish, restaurant, and storage services for scheduled maintenance tasks.
- `SupportModule` uses `AiModule` for support-message classification.
- `NotificationsModule` uses `UsersModule`.
- `PaymentsModule` is currently an empty module and has no implemented payment-processing functionality.

The diagram represents the documented NestJS module relationships, not every provider-level dependency or runtime interaction. Infrastructure configuration is shown separately from feature-module dependencies.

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

- `OrderService` creates orders, calculates totals, saves them through the repository, and emits domain events.
- `OrdersGateway` listens for `ORDER_CREATED` and `ORDER_STATUS_CHANGED` and broadcasts real-time updates to connected WebSocket clients.
- `NotificationsService` adds an `order-confirmation` job to the BullMQ `notifications` queue.
- `NotificationProcessor` processes the job, retrieves the required order and customer data, builds the confirmation email, and sends it through `MailerService`.
- Notification jobs use up to five attempts with exponential backoff starting at two seconds.
- Redis-based locking and notification status tracking provide protection against duplicate email processing.
- Request IDs are propagated from order creation into notification jobs and worker logs, supporting correlation across the HTTP request and asynchronous processing.
- Failed notification jobs are retained for inspection; completed jobs are retained up to the configured limit.

**Reliability consideration:** Order persistence and notification queue submission are separate operations. The current implementation does not demonstrate a transactional outbox, so a failure between these operations can leave an order saved without its confirmation job being queued.

### 4.4 Distributed WebSocket communication

The application uses a Socket.IO Redis adapter to support event communication across multiple WebSocket server instances.

The adapter distributes Socket.IO events between connected instances through Redis. This addresses cross-instance WebSocket event delivery, but it does not synchronize the in-memory business repositories.

Consequently, distributed WebSocket communication is implemented, while shared and persistent business data remains an outstanding architectural limitation.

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
| Real-time communication          | Socket.IO gateway with Redis adapter for cross-instance event communication.                               |
| Observability and reliability    | Health endpoints, request logging, timeout handling, and graceful shutdown support operational monitoring. |

### 5.1 Request ID propagation

The HTTP request ID middleware runs before request-body parsing. It accepts an incoming `X-Request-Id` header or generates a UUID when one is not supplied.

The middleware assigns the ID to the request and returns it in the response header.

The logging interceptor includes the request ID in structured request-completion and error logs, along with request metadata, outcome, status, and duration.

For order creation, the request ID is passed through the controller and order service. The notification service includes it in the BullMQ job payload, allowing the notification processor to log the same ID when processing the job.

The Day74 live verification confirmed request ID continuity across:

1. HTTP order creation.
2. Order-created logging.
3. Notification job enqueueing.
4. Notification processing.
5. Background worker completion.

Sensitive credentials and token values are not intended to be included in these logs.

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

## 7. Known Divergences

Remaining implementation gaps and technical debt are maintained in [`docs/GAPS.md`](GAPS.md).

This section intentionally contains no outstanding Day72 or Day73 implementation-divergence table. The previously recorded Socket.IO Redis adapter and initial API integration coverage work have been implemented. Remaining limitations, including incomplete API integration coverage and in-memory business data, are documented separately in `docs/GAPS.md`.
