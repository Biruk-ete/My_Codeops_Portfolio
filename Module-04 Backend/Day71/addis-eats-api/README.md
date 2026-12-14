# Addis Eats API

A NestJS REST API for Addis Eats, a food ordering and delivery platform. The project demonstrates backend development concepts including authentication, role-based authorization, order management, input validation, file uploads, API documentation, automated testing, real-time updates using WebSockets, background job processing, and worker threads.

## Technology Stack

- **Runtime:** Node.js 22
- **Framework:** NestJS
- **Language:** TypeScript
- **Authentication:** JWT and Passport
- **Validation:** class-validator and class-transformer
- **Real-time communication:** Socket.IO and NestJS WebSocket Gateway
- **Background jobs:** BullMQ and Redis
- **Scheduling:** @nestjs/schedule
- **CPU-intensive tasks:** Node.js worker_threads
- **Testing:** Jest
- **API documentation:** Swagger / OpenAPI
- **Logging:** Pino and NestJS Logger

## Features

### Authentication and Authorization

- JWT access and refresh token authentication.
- Role-based access control.
- Supported roles: Customer, Courier, Restaurant, and Staff.
- Protected endpoints using authentication and authorization guards.
- Order ownership and permission checks.

### Order Management

- Create and retrieve orders.
- Update order status according to permitted status transitions.
- Customer and courier order ownership checks.
- Restaurant-specific order access.
- Consistent paginated API responses.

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

**WebSocket events:**

| Event                  | Description                                                   |
| ---------------------- | ------------------------------------------------------------- |
| `order.created`        | Notifies the relevant restaurant when a new order is created. |
| `order.status_changed` | Notifies subscribers when an order status changes.            |
| `watchOrder`           | Client request to subscribe to an order.                      |

See [`docs/events.md`](docs/events.md) for event payloads and firing conditions.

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
- Image upload validation and processing.
- Request size limits.
- Rate limiting.
- CORS configuration.
- Centralized exception handling.
- Request ID and structured logging.

### Graceful Shutdown

The application enables NestJS shutdown hooks.

During graceful shutdown, NestJS shutdown hooks allow the application to close its resources. BullMQ workers stop accepting new jobs and attempt to finish jobs already in progress before closing their connections. If a job is interrupted before completion, BullMQ can retry it according to its configured retry policy. Graceful shutdown reduces disruption but does not guarantee that every active job finishes.

### API Documentation

Swagger documentation is available in development at:

`http://localhost:3000/docs`

The REST API uses the `/api/v1` base path.

## Project Setup

### Requirements

- Node.js 22
- npm
- Redis 7 or compatible Redis server

### 1. Clone the repository

```bash
git clone <repository-url>
cd <cloned-repository-directory>
cd "Module-04 Backend/Day70/addis-eats-api"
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

If a container named `addis-eats-redis` already exists, do not run this command again. Start and use the existing container instead. The command above configures persistence for a new container; an existing container created without the volume and AOF options does not gain those settings automatically.

### 4. Configure environment variables

Create your local environment file:

```bash
cp .env.example .env
```

Update the values in `.env` with secure, randomly generated secrets.

The application requires configuration similar to:

```env
JWT_ACCESS_SECRET=replace_with_a_secure_random_secret
JWT_REFRESH_SECRET=replace_with_a_different_secure_random_secret

REDIS_HOST=localhost
REDIS_PORT=6379

ORPHAN_CLEANUP_ENABLED=false
```

Use different secrets for access and refresh tokens. Never commit your `.env` file.

Keep `ORPHAN_CLEANUP_ENABLED=false` unless you have verified that the reference data used by the cleanup worker is complete and reliable.

### 5. Run the seed validation script

Run the seed script to verify the initial application data:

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
```

The project includes unit tests for services, controllers, authorization guards, order policies, WebSocket functionality, background job processors, scheduling, and file upload handling.

The Day 70 verification completed successfully with:

- 34 test suites passed.
- 328 tests passed.
- TypeScript verification completed without errors.
- NestJS production build completed successfully.

### Day 70 Integration Verification

Run the Day 70 audit checks:

```bash
npm run audit
```

Validate the seed data:

```bash
npm run seed
```

Run the Newman API integration tests:

```bash
npm run test:api
```

The Newman collection requires the API to be running. Start Redis and the API before running the integration tests.

The verified Newman run completed with:

- 8 requests executed.
- 13 assertions passed.
- 0 failures.


### Upload Testing

Upload validation scenarios can be tested using:

```bash
bash scripts/upload-matrix.sh
```

The authorization test matrix is available at:

```bash
bash scripts/authz-matrix.sh
```

These scripts require the API to be running and the appropriate test authentication tokens.

## Documentation

Additional project documentation is available in the `docs/` directory.

| File                               | Description                                                                                                |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `docs/events.md`                   | WebSocket events, payloads, and firing conditions                                                          |
| `docs/rules.md`                    | Order and authorization business rules                                                                     |
| `docs/SECURITY.md`                 | Security implementation and considerations                                                                 |
| `docs/api-standard.md`             | API response and endpoint standards                                                                        |
| `docs/Testing Documentation.docx`  | Project testing documentation                                                                              |
| `docs/day68-operations-runbook.md` | Day 68 queue operations, retry policies, failure testing, recovery procedures, and operational limitations |
| `docs/AUDIT.md` | Day 70 audit results, checks, and verification notes |
| `docs/GAPS.md` | Known technical debt and remaining project limitations |
| `docs/MODULE-INVENTORY.md` | NestJS module inventory and dependency analysis |
| `docs/module-graph.jpg` | Visual representation of the module architecture |

## Project Scope

This project is a backend training application. It currently uses in-memory repositories for application data and is configured for a single API instance.

Redis is used for background job storage and processing, but it does not make the application's in-memory business data persistent.

A distributed WebSocket deployment using a Redis adapter is not included in the current implementation.

## License

This project is developed as part of a backend software development training program.

## Clean-Clone Verification

The Day 70 repository was cloned into a fresh directory directly from GitHub and verified independently on December 12, 2026.

The following steps completed successfully:

| Verification | Result |
|---|---|
| Fresh GitHub clone | Passed |
| Dependency installation (`npm ci`) | Passed |
| Seed validation (`npm run seed`) | Passed |
| Architecture audit (`npm run audit`) | 12/12 checks passed |
| TypeScript verification (`npx tsc --noEmit`) | Passed |
| Unit tests | 34 suites, 328 tests passed |
| Production build (`npm run build`) | Passed |
| NestJS application startup | Passed |
| Newman API integration tests | 8 requests, 13 assertions, 0 failures |

The application started successfully with Redis running, and the Newman collection verified registration, authentication, authorization, token refresh, and refresh-token reuse protection.

**Dependency note:** `npm ci` completed successfully but reported 49 dependency vulnerabilities. These require further dependency security review.
