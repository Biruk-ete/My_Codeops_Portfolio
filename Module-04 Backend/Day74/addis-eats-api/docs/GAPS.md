# Day 74 — Known Gaps and Technical Debt

This document records the known limitations and remaining technical debt in the Addis Eats API as of Day74.

The entries are prioritized according to their impact on data integrity, deployment, reliability, and verification.

## 1. Business Data Uses In-Memory Repositories

**Priority:** High

**Current limitation:**

Users, restaurants, dishes, and orders are stored in in-memory repositories rather than a persistent database.

**Impact:**

Application data is lost when the API process restarts. The current implementation is suitable for development and training, but not for production data storage.

**Recommended improvement:**

Integrate PostgreSQL or another persistent database using TypeORM or another suitable persistence layer. Add database migrations and integration tests.

**Day74 disposition:** Reviewed. Persistent database integration is outside the scope of this build. The in-memory repositories remain a documented limitation; no database migration or persistent storage implementation is claimed.

## 2. Multiple API Instances Are Not Supported for Shared Business Data

**Priority:** High

**Current limitation:**

The application uses process-local in-memory repositories for business data.

**Impact:**

Running multiple API instances would result in separate copies of business data. Requests handled by different instances would not necessarily see the same application state.

The Socket.IO Redis adapter supports cross-instance WebSocket event distribution, but it does not synchronize the application's in-memory business repositories.

**Recommended improvement:**

Move business data into a shared persistent database before introducing horizontal API scaling. Verify shared application state across multiple API instances.

## 3. Newman API Test Coverage Is Limited

**Priority:** Medium

**Current limitation:**

A Postman collection and the `test:api` npm script are available. The current integration collection verifies selected critical API workflows, but it does not cover every documented API operation.

**Day74 verification:**

The current Newman collection completed successfully on December 16, 2026:

- 21 requests executed.
- 21 test scripts executed.
- 24 assertions passed.
- Zero failures.

The exported OpenAPI specification contains 25 paths and 31 documented method/path operations. All 10 unique method/path combinations represented in the current Postman collection were matched against the OpenAPI specification.

This confirms that the current collection's requests are documented. It does not mean that all 31 documented operations have automated integration tests.

**Impact:**

Some documented endpoints and their validation, authorization, error-response, and response-shape behavior still need broader automated integration coverage.

**Recommended improvement:**

Expand the Newman collection to cover the remaining documented API operations and important edge cases. Keep the collection and OpenAPI specification synchronized as the API evolves.

## 4. Seed Script Does Not Populate the Running API

**Priority:** Medium

**Current limitation:**

The seed script creates and validates its own in-memory repository instances. It does not populate the repositories used by the running NestJS application.

**Impact:**

The seed command successfully verifies the required users, roles, restaurants, dishes, and order statuses, but those records are not automatically available through the running API.

**Recommended improvement:**

Introduce shared persistent storage or redesign the seed process to initialize the application's actual repositories. Add integration tests that verify seeded records through API endpoints.

**Day74 disposition:** Reviewed. Seed redesign is outside the scope of this build. The seed script still uses separate in-memory repositories and does not populate the running API.

---

## Conclusion

The Day74 implementation demonstrates backend integration concepts including authentication, authorization, request tracing, structured logging, background processing, scheduled jobs, WebSockets, OpenAPI documentation, and automated API integration testing.

The gaps above identify the remaining work required before the application can be considered suitable for production deployment or fully verified across its documented API contract.

These limitations are documented deliberately. Implemented functionality and outstanding technical debt are kept separate so that future development can address them without overstating the current system's capabilities.
