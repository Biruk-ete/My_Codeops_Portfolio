# Day 72 — Known Gaps and Technical Debt

This document records known limitations and remaining integration work in the Addis Eats API.

The entries are prioritized according to their impact on data integrity, deployment, reliability, and verification.

## 1. Business Data Uses In-Memory Repositories

**Priority:** High

**Current limitation:**

Users, restaurants, dishes, and orders are stored in in-memory repositories rather than a persistent database.

**Impact:**

Application data is lost when the API process restarts. The current implementation is suitable for development and training, but not for production data storage.

**Recommended improvement:**

Integrate PostgreSQL or another persistent database using TypeORM or another suitable persistence layer. Add database migrations and integration tests.

**Day72 disposition:** Reviewed. Persistent database integration is not part of this build. The in-memory repositories remain a documented limitation; no database migration or persistence implementation is claimed.

## 2. Multiple API Instances Are Not Supported for Shared Business Data

**Priority:** High

**Current limitation:**

The application is designed to run as a single API instance. Its business repositories are stored in local process memory.

**Impact:**

Running multiple API instances would result in separate copies of business data. Requests handled by different instances would not necessarily see the same application state.

**Recommended improvement:**

Move business data into a shared persistent database before introducing horizontal API scaling.

## 3. Distributed WebSocket Communication Is Not Implemented

**Priority:** Medium

**Current limitation:**

The Socket.IO gateway does not use a Redis adapter for communication across multiple API instances.

**Impact:**

WebSocket events emitted by one API instance are not automatically distributed to clients connected to other instances.

**Recommended improvement:**

Introduce a Socket.IO Redis adapter and verify event delivery across multiple API instances.

## 4. Newman API Test Coverage Is Limited

**Priority:** Medium

**Current limitation:**

A Postman collection and the test:api npm script are available. The existing collection contains eight requests and thirteen assertions covering registration, duplicate registration, login, profile access, authorization, public restaurant access, token refresh, and refresh-token reuse.

**Historical verification:**

The Day70 collection completed successfully with eight requests executed, thirteen assertions passed, and zero failures during the December 2026 clean-clone verification.

**Day72 status:**

The API collection has not yet been successfully verified against the Day72 acceptance criteria. The current Day72 integration verification remains pending.

**Impact:**

The collection does not yet provide complete automated coverage of the Day72 endpoint contract, including dish updates, logout, order-time price snapshots, same-restaurant validation, pagination, and the relevant authorization scenarios.

**Recommended improvement:**

Expand and run the Newman collection to cover the Day72 endpoint, authorization, validation, and response-shape requirements. Complete the remaining integration coverage as Day73 work.

## 5. Seed Script Does Not Populate the Running API

**Priority:** Medium

**Current limitation:**

The seed script creates and validates its own in-memory repository instances. It does not populate the repositories used by the running NestJS application.

**Impact:**

The seed command successfully verifies the required users, roles, restaurants, dishes, and order statuses, but those records are not available through the running API.

**Recommended improvement:**

Introduce shared persistent storage or redesign the seed process to initialize the application's actual repositories. Add integration tests that verify seeded records through API endpoints.

**Day72 disposition:** Reviewed. Seed redesign is not part of this build. The seed script still uses separate in-memory repositories and does not populate the running API.

---

## Conclusion

The current application demonstrates several backend integration concepts, including authentication, authorization, background processing, scheduled jobs, WebSockets, and centralized configuration.

The gaps above identify the main areas requiring further work before the application can be considered suitable for production deployment or fully verified through automated API integration testing.
