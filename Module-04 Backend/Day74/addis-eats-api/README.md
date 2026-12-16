# Addis Eats API

A NestJS REST API for Addis Eats, a food ordering and delivery platform. The project demonstrates backend development concepts including authentication, role-based authorization, order management, input validation, file uploads, API documentation, automated testing, real-time updates using WebSockets, background job processing, and worker threads.

## Technology Stack

- **Runtime:** Node.js 22
- **Framework:** NestJS
- **Language:** TypeScript
- **Authentication:** JWT and Passport
- **Validation:** class-validator and class-transformer
- **Real-time communication:** Socket.IO and NestJS WebSocket Gateway
- **WebSocket scaling:** Socket.IO Redis adapter
- **Background jobs:** BullMQ and Redis
- **Scheduling:** @nestjs/schedule
- **CPU-intensive tasks:** Node.js worker_threads
- **Testing:** Jest and Newman
- **API documentation:** Swagger / OpenAPI
- **Logging:** Pino and NestJS Logger

## Features

### Authentication and Authorization

- JWT access and refresh token authentication.
- Role-based access control.
- Supported roles: Customer, Courier, Restaurant, and Staff.
- Protected endpoints using authentication and authorization guards.
- Order ownership and permission checks.
- Refresh-token revocation through `POST /auth/logout`.

**Logout behavior:** Logging out clears the user's stored refresh-token hash. The current access token remains valid until it expires, with a maximum lifetime of 15 minutes. Because the application stores one refresh-token hash per user, logging out also invalidates refresh-token use on other devices.

### Order Management

- Create and retrieve orders.
- Update order status according to permitted transitions.
- Customer and courier order ownership checks.
- Restaurant-specific order access.
- Same-restaurant validation when creating orders.
- Order-time price snapshots using `priceSantim`.
- Consistent paginated API responses.

**Order integrity:** Clients submit dish IDs rather than prices. The application retrieves the authoritative dish information and captures its name and `priceSantim` when creating the order. It calculates `totalSantim` from those stored prices and rejects an order if a selected dish belongs to a different restaurant.

### Order Status Machine

Order status changes are defined in one centralized `TRANSITIONS` object.

The five statuses are:

- `pending`
- `preparing`
- `on_the_way`
- `delivered`
- `cancelled`

The permitted transitions are:

| Current status | Next status  | Authorized role        |
| -------------- | ------------ | ---------------------- |
| `pending`      | `preparing`  | Restaurant             |
| `pending`      | `cancelled`  | Customer or Restaurant |
| `preparing`    | `on_the_way` | Courier                |
| `preparing`    | `cancelled`  | Restaurant             |
| `on_the_way`   | `delivered`  | Courier                |

Delivered and cancelled orders are terminal states.

The implementation has five unique valid status pairs and six role-specific permissions. A table-driven unit test covers all 25 possible current-status and target-status pairs. Invalid transitions are rejected with a conflict response. The order policy separately checks the user's role and resource ownership, with Staff bypass behavior.

### Dish Management

- Retrieve dishes with pagination.
- Retrieve dishes belonging to a specific restaurant.
- Update dishes using `PATCH /dishes/:id`.
- Validate dish updates using `UpdateDishDto`.
- Enforce ownership through `DishPolicy`.

Staff can update any dish. A restaurant account can update only dishes belonging to its assigned restaurant. The update DTO does not allow clients to change a dish's restaurant ownership.

### Pagination and Money Units

All collection endpoints return a consistent `Page<T>` response:

```json
{
  "items": [],
  "total": 0,
  "limit": 20,
  "offset": 0
}
```

Pagination uses a default limit of 20, a maximum limit of 50, and a default offset of 0.

Monetary fields are named to identify their unit. Examples include:

- `priceSantim`
- `totalSantim`

The `total` field in a paginated response represents the number of matching records, not a monetary amount.

### Real-Time Updates

The API uses Socket.IO through the `/orders` WebSocket namespace.

Implemented functionality includes:

- JWT authentication during the WebSocket connection handshake.
- Automatic rejection of invalid or expired access tokens.
- User-specific and restaurant-specific rooms.
- Authorized order-room subscriptions through `watchOrder`.
- Real-time order status notifications.
- New-order notifications sent to the relevant restaurant.
- Reconnection support with automatic room rejoining and REST API state refresh.
- Redis adapter integration for cross-instance Socket.IO event communication.

**WebSocket events:**

| Event                  | Description                                                   |
| ---------------------- | ------------------------------------------------------------- |
| `order.created`        | Notifies the relevant restaurant when a new order is created. |
| `order.status_changed` | Notifies subscribers when an order status changes.            |
| `watchOrder`           | Client request to subscribe to an order.                      |

See [`docs/events.md`](docs/events.md) for event payloads and firing conditions.

The Redis adapter supports distributed WebSocket communication. However, it does not make the application's in-memory business repositories shared or persistent across API instances.

### Background Jobs and Queue Processing

The application uses BullMQ with Redis to process asynchronous tasks outside the HTTP request lifecycle.

**Implemented queues:**

| Queue            | Responsibility                                           |
| ---------------- | -------------------------------------------------------- |
| `notifications`  | Processes order confirmation emails.                     |
| `support-triage` | Classifies support messages using the AI triage service. |
| `maintenance`    | Processes scheduled orphan-image cleanup jobs.           |

**Notification processing**

- Order confirmation emails are queued after an order is created.
- Job payloads contain the order ID rather than the entire order object.
- Request IDs are propagated into notification jobs for log correlation.
- Deterministic job IDs prevent duplicate queue submissions while the original job is retained.
- Redis locks and sent-status markers provide additional duplicate-processing protection.
- Failed jobs are retried up to five attempts using exponential backoff, starting at 2 seconds.
- Completed jobs retain the latest 1,000 records.
- Failed jobs are retained for inspection.

**Support classification**

- Support messages are saved before classification is queued.
- The API returns the support message without waiting for AI classification.
- The worker retrieves the message by ID and performs classification asynchronously.
- Failed classification jobs are retried up to five attempts.
- A message is marked `FAILED` after its final unsuccessful attempt.

**Maintenance and scheduling**

- A weekly orphan-image cleanup job is scheduled for Sunday at 03:00.
- The schedule uses the `Africa/Addis_Ababa` timezone.
- The scheduler enqueues a job; the maintenance worker performs the cleanup.
- Date-based job IDs prevent duplicate scheduling for the same date.
- Files are checked against restaurant and dish image references.
- Files younger than 24 hours are excluded.
- Cleanup runs in dry-run mode by default. Actual deletion requires explicit configuration.

**Redis outage policy**

The application currently uses a best-effort queue submission policy for notifications and support classification.

- If notification enqueueing fails, the order remains created and the failure is logged. The confirmation email may not be sent automatically.
- If support classification enqueueing fails, the support message remains saved with `PENDING` status. It requires a recovery or requeue operation.
- If maintenance scheduling fails, the failure is logged. The next scheduled run can attempt to enqueue the cleanup job again.

This policy prioritizes order creation and support-message submission over immediate background processing. It does not provide guaranteed delivery of every background task.

**Idempotency and delivery guarantees**

BullMQ retries provide at-least-once processing behavior. Deterministic job IDs, Redis locks, and sent-status markers reduce duplicate work.

However, exactly-once email delivery is not guaranteed. If an email provider accepts a message and the application crashes before recording its sent status in Redis, a retry may send the email again. Provider-level idempotency or a more robust delivery design, such as a transactional outbox, would be needed to address this failure window.

### Worker Threads and Event Loop Monitoring

The application demonstrates Node.js concurrency concepts using:

- `monitorEventLoopDelay` from `node:perf_hooks` to monitor event-loop delay, logging mean and p99 latency every 10 seconds.
- A deliberately blocking health endpoint to demonstrate synchronous CPU-bound work.
- A CSV generation worker using Node.js `worker_threads`.
- A separate health endpoint to demonstrate CPU-intensive work outside the main JavaScript thread.

Worker threads are intended for CPU-intensive operations. They are different from BullMQ workers, which process asynchronous jobs through a queue.

### Security and Validation

- Global request validation.
- Role-based and resource-level authorization.
- Order ownership policies.
- Dish ownership policy.
- Image upload validation and processing.
- Request size limits.
- Rate limiting.
- CORS configuration.
- Centralized exception handling.
- Request ID propagation.
- Structured request and application logging.
- Sensitive-field redaction in logs.

### Request Tracing and Structured Logging

The API assigns a request ID to incoming HTTP requests. It accepts an incoming `X-Request-Id` header or generates a UUID when one is not supplied.

The request ID is returned in the response header and included in structured request logs.

For order creation, the request ID is propagated through the order service and notification queue into the background processor. This allows related operations to be correlated across the HTTP request and asynchronous job processing.

The Day74 live verification confirmed the same request ID across order creation, notification enqueueing, and notification worker completion.

### Graceful Shutdown

The application enables NestJS shutdown hooks.

During graceful shutdown, NestJS shutdown hooks allow the application to close its resources. BullMQ workers stop accepting new jobs and attempt to finish jobs already in progress before closing their connections. If a job is interrupted before completion, BullMQ can retry it according to its configured retry policy. Graceful shutdown reduces disruption but does not guarantee that every active job finishes.

## API Documentation

Swagger documentation is available in development at:

`http://localhost:3000/docs`

The REST API uses the `/api/v1` base path.

The OpenAPI specification is exported to:

`openapi.json`

This file provides a version-controlled API contract that can also be imported into Postman.

The current OpenAPI specification contains 25 distinct paths and 31 documented method/path operations.

### API Endpoint Additions

| Method  | Endpoint                         | Purpose                                                |
| ------- | -------------------------------- | ------------------------------------------------------ |
| `GET`   | `/api/v1/restaurants/:id/dishes` | Retrieve a restaurant's paginated dishes.              |
| `PATCH` | `/api/v1/dishes/:id`             | Update a dish with restaurant ownership authorization. |
| `POST`  | `/api/v1/auth/logout`            | Revoke the authenticated user's refresh token.         |

The application also uses paginated responses for collection endpoints such as restaurants, dishes, orders, restaurant dishes, restaurant orders, and pending dish-description suggestions.

## Project Setup

### Requirements

- Node.js 22
- npm
- Redis 7 or compatible Redis server
- Docker (optional, for running Redis locally)

### 1. Clone the repository

```bash
git clone <repository-url>
cd <cloned-repository-directory>
cd "Module-04 Backend/Day74/addis-eats-api"
```

### 2. Install dependencies

```bash
npm ci
```

### 3. Start Redis

For a new local Docker-based Redis instance with a persistent volume and AOF enabled, run:

```bash
docker run -d \
  --name addis-eats-redis \
  -p 6379:6379 \
  -v addis-eats-redis-data:/data \
  --restart unless-stopped \
  redis:7-alpine redis-server --appendonly yes
```

If a container named `addis-eats-redis` already exists, do not run this command again. Start and use the existing container instead.

Make sure the host port in the Docker mapping matches `REDIS_PORT` in your `.env` file. For example, if Docker maps host port `6380` to container port `6379`, configure `REDIS_PORT=6380`.

The command above configures persistence for a new container. An existing container created without the volume and AOF options does not gain those settings automatically.

### 4. Configure environment variables

Create your local environment file:

```bash
cp .env.example .env
```

Update the values in `.env` with secure, randomly generated secrets.

Use different secrets for access and refresh tokens. Configure Redis and other environment variables according to `.env.example`.

Never commit your `.env` file.

Keep `ORPHAN_CLEANUP_ENABLED=false` unless you have verified that the reference data used by the cleanup worker is complete and reliable.

### 5. Run the seed validation script

```bash
npm run seed
```

The script verifies seeded users, roles, restaurants, dishes, orders, relationships, and password hashes. It can be run repeatedly.

**Important:** The project currently uses in-memory repositories. The seed script creates and validates temporary repository instances; it does not persist data or populate the repositories of an already-running API process.

## Running the Application

```bash
# Development
npm run start

# Watch mode
npm run start:dev

# Production
npm run build
npm run start:prod
```

The API runs at:

`http://localhost:3000`

During development, the WebSocket test page is available at:

`http://localhost:3000/live.html`

This page is served only outside production mode.

## Testing

Run the automated tests:

```bash
# Run all unit tests
npm test -- --runInBand

# Run end-to-end tests
npm run test:e2e

# Generate test coverage
npm run test:cov

# TypeScript verification
npx tsc --noEmit

# Production build
npm run build

# Lint
npm run lint

# Newman API integration tests
npm run test:api
```

### Day74 Verification Results

The following results were verified during Day74:

| Verification                   | Result                                                             |
| ------------------------------ | ------------------------------------------------------------------ |
| Jest test suites               | 38 passed, 1 skipped                                               |
| Jest test cases                | 388 passed, 1 skipped                                              |
| TypeScript verification        | Passed                                                             |
| NestJS production build        | Passed                                                             |
| Lint                           | 0 errors, 99 warnings                                              |
| Newman API integration         | 21 requests, 24 assertions, 0 failures                             |
| OpenAPI export                 | Passed                                                             |
| OpenAPI specification          | 25 paths, 31 documented operations                                 |
| Postman/OpenAPI route matching | All 10 unique Postman method/path combinations matched             |
| Request ID tracing             | Verified through order creation and notification worker processing |

The skipped test and suite are reported separately and are not counted as passing tests.

The lint warnings are not reported as errors. They still require review, particularly existing Jest `unbound-method` warnings and the `no-misused-spread` warnings in notification service tests.

The Postman/OpenAPI comparison confirms that all 10 unique method/path combinations used by the current collection are documented. It does not mean that all 31 documented OpenAPI operations have automated integration tests.

### Authorization Testing

Run the authorization matrix:

```bash
bash scripts/authz-matrix.sh
```

The script tests authentication, order ownership, permitted order transitions, dish ownership, staff permissions, and staff-only permanent order deletion.

The earlier verified Day72 run completed with 26 checks passed and 0 failures. This is a historical Day72 result, not a new Day74 authorization-matrix run.

### Upload Testing

Run the upload validation matrix:

```bash
bash scripts/upload-matrix.sh
```

The script requires the API to be running and a valid restaurant authentication token in `RESTAURANT_TOKEN`.

The earlier verified Day72 run completed with 9 checks passed and 0 failures. This is a historical Day72 result, not a new Day74 upload-matrix run.

### Newman API Integration Testing

Run the current API collection:

```bash
npm run test:api
```

The Newman collection requires the API to be running. Start Redis and the API before running the integration tests.

The Day74 verification completed with:

- 21 requests executed.
- 21 test scripts executed.
- 24 assertions passed.
- 0 failures.

The collection covers selected critical flows, including health checks, authentication, role-specific order access, invalid pagination, order creation, order ownership, cancellation, and staff deletion.

The current integration suite provides useful critical-flow coverage, but it does not cover every endpoint or every documented OpenAPI operation.

## Documentation

Additional project documentation is available in the `docs/` directory.

| File                               | Description                                                                 |
| ---------------------------------- | --------------------------------------------------------------------------- |
| `docs/DESIGN.md`                   | Architecture, API contract, status machine, and implementation divergences. |
| `docs/events.md`                   | WebSocket events, payloads, and firing conditions.                          |
| `docs/rules.md`                    | Order and authorization business rules.                                     |
| `docs/SECURITY.md`                 | Security implementation and considerations.                                 |
| `docs/api-standard.md`             | API response and endpoint standards.                                        |
| `docs/GAPS.md`                     | Known technical debt and remaining project limitations.                     |
| `docs/day68-operations-runbook.md` | Queue operations, retry policies, failure testing, and recovery procedures. |
| `docs/AUDIT.md`                    | Earlier project audit results and verification notes.                       |
| `docs/MODULE-INVENTORY.md`         | NestJS module inventory and dependency analysis.                            |
| `docs/module-graph.jpg`            | Visual representation of the module architecture.                           |
| `docs/Testing Documentation.docx`  | Historical testing documentation; not the current Day74 test specification. |
| `openapi.json`                     | Exported OpenAPI specification for API inspection and Postman import.       |

## Project Scope and Known Limitations

This project is a backend training application. It currently uses in-memory repositories for application data and is configured for a single API instance for its business data.

Redis is used for background job storage and processing, as well as Socket.IO adapter communication. However, Redis does not make the application's in-memory business data persistent or shared between API instances.

The Socket.IO Redis adapter supports cross-instance WebSocket event communication. It does not solve the separate problem of sharing application business data.

Other limitations include:

- No persistent relational database integration for business repositories.
- No complete payment-processing implementation.
- Partial automated API integration coverage.
- Best-effort queue submission rather than guaranteed delivery.
- No transactional outbox for reliable event and notification delivery.
- The seed validation script does not populate the running API's in-memory repositories.

See [`docs/DESIGN.md`](docs/DESIGN.md) and [`docs/GAPS.md`](docs/GAPS.md) for the architecture and remaining limitations.

## Historical Day70 Verification

The earlier Day70 verification completed successfully with:

- 34 test suites passed.
- 328 tests passed.
- TypeScript verification completed without errors.
- NestJS production build completed successfully.
- Newman API integration tests: 8 requests, 13 assertions, and 0 failures.

These are historical Day70 results, not the current Day74 results.

## License

This project is developed as part of a backend software development training program.

## Historical Clean-Clone Verification

The Day70 repository was cloned into a fresh directory directly from GitHub and verified independently on December 12, 2026.

| Verification                                 | Historical result                     |
| -------------------------------------------- | ------------------------------------- |
| Fresh GitHub clone                           | Passed                                |
| Dependency installation (`npm ci`)           | Passed                                |
| Seed validation (`npm run seed`)             | Passed                                |
| Architecture audit (`npm run audit`)         | 12/12 checks passed                   |
| TypeScript verification (`npx tsc --noEmit`) | Passed                                |
| Unit tests                                   | 34 suites, 328 tests passed           |
| Production build (`npm run build`)           | Passed                                |
| NestJS application startup                   | Passed                                |
| Newman API integration tests                 | 8 requests, 13 assertions, 0 failures |

**Historical dependency note:** The Day70 `npm ci` run reported 49 dependency vulnerabilities. These require further dependency security review.
