# Addis Eats API

A NestJS REST API for Addis Eats, a food ordering and delivery platform. The project demonstrates backend development concepts including authentication, role-based authorization, order management, input validation, file uploads, API documentation, automated testing, and real-time updates using WebSockets.

## Technology Stack

- **Runtime:** Node.js 22
- **Framework:** NestJS
- **Language:** TypeScript
- **Authentication:** JWT and Passport
- **Validation:** class-validator and class-transformer
- **Real-time communication:** Socket.IO and NestJS WebSocket Gateway
- **Testing:** Jest
- **API documentation:** Swagger / OpenAPI
- **Logging:** Pino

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

### API Documentation

Swagger documentation is available in development at:

`http://localhost:3000/docs`

The REST API uses the `/api/v1` base path.

## Project Setup

### Requirements

- Node.js 22
- npm

### 1. Clone the repository

```bash
git clone <repository-url>
cd addis-eats-api
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create your local environment file:

```bash
cp .env.example .env
```

Update the values in `.env` with secure, randomly generated secrets.

The example file contains:

```env
JWT_ACCESS_SECRET=replace_with_a_secure_random_secret
JWT_REFRESH_SECRET=replace_with_a_different_secure_random_secret
```

Use different secrets for access and refresh tokens. Never commit your `.env` file.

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
```

The project includes unit tests for services, controllers, authorization guards, order policies, WebSocket functionality, and file upload handling.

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

| File                              | Description                                       |
| --------------------------------- | ------------------------------------------------- |
| `docs/events.md`                  | WebSocket events, payloads, and firing conditions |
| `docs/rules.md`                   | Order and authorization business rules            |
| `docs/SECURITY.md`                | Security implementation and considerations        |
| `docs/api-standard.md`            | API response and endpoint standards               |
| `docs/Testing Documentation.docx` | Project testing documentation                     |

## Project Scope

This project is a backend training application. It currently uses in-memory repositories for application data and is configured for a single API instance.

A distributed WebSocket deployment using a Redis adapter is not included in the current implementation.

## License

This project is developed as part of a backend software development training program.
