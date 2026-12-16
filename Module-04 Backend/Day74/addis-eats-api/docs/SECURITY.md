# Day 63 - API Security Assessment

## Overview

This document records the results of the manual API security tests performed during Day 63 of the Addis Eats project.

The purpose was to test whether the API protects authentication, authorization, request validation, rate limiting, CORS, and internal error information.

## 1. Security Attack Results

| #   | Attack                                                  | Expected Result         | Actual Result                                                    | Status |
| --- | ------------------------------------------------------- | ----------------------- | ---------------------------------------------------------------- | ------ |
| 1   | Access orders belonging to other customers              | 404                     | Own orders returned 200; other tested IDs returned 404           | PASS   |
| 2   | Register with `"roles": ["staff"]`                      | 400                     | 400 Bad Request                                                  | PASS   |
| 3   | Submit six incorrect login attempts                     | 429                     | First five returned 401; sixth returned 429 with Retry-After: 60 | PASS   |
| 4   | Submit a 5 MB JSON request                              | 413                     | 413 Payload Too Large                                            | PASS   |
| 5   | Customer deletes an order                               | 403                     | 403 Forbidden — Insufficient role                                | PASS   |
| 6   | Request protected endpoint without Authorization header | 401                     | 401 Unauthorized                                                 | PASS   |
| 7   | Request protected endpoint with expired access token    | 401                     | 401 Unauthorized                                                 | PASS   |
| 8   | Access Swagger documentation in production              | 404                     | 404 Not Found                                                    | PASS   |
| 9   | Send OPTIONS preflight from `https://evil.example`      | Not allowed             | 204 No Content; no Access-Control-Allow-Origin header            | PASS   |
| 10  | Trigger an internal server error                        | 500 without stack trace | 500 Internal Server Error with generic message                   | PASS   |

## 2. Detailed Findings

### Attack 1 - Order Ownership (API1)

Tested order IDs 1–250 using a customer access token.

- Six orders returned 200.
- The six accessible orders belonged to the authenticated customer (`user-1`).
- The remaining 244 IDs returned 404.
- No other customer's order was exposed in the tested range.

**Result:** PASS for the tested data.
![Order Ownership Test](./security-screenshots/01-order-ownership-cross-customer-denied.png)

### Attack 2 - Mass Assignment (API3)

Attempted to register a customer while supplying:

`"roles": ["staff"]`

The API rejected the request with:

- HTTP 400 Bad Request
- Message: `property roles should not exist`

**Result:** PASS.
![Mass Assignment Test](./security-screenshots/02-mass-assignment.png)

### Attack 3 - Login Rate Limiting (API6)

Submitted six consecutive login attempts using an incorrect password.

- Attempts 1–5 returned HTTP 401.
- Attempt 6 returned HTTP 429 Too Many Requests.
- Response included `Retry-After: 60`.

**Result:** PASS.
![Login Rate Limiting Test](./security-screenshots/03-login-rate-limit-blocked.png)

### Attack 4 - Large Request Body (API4)

Submitted a JSON request with a 5 MB payload.

The API returned:

- HTTP 413 Payload Too Large
- Message: `Request body is too large`

The API rejected the oversized request.

**Result:** PASS.
![Large Request Body Test](./security-screenshots/04-large-request-body.png)

### Attack 5 - Customer Delete Permission (API5)

Attempted to permanently delete an order using a valid customer access token.

Request:

`DELETE /api/v1/orders/3`

Actual response:

- HTTP 403 Forbidden
- Message: `Insufficient role`

The endpoint was updated to require the `staff` role using `@Roles('staff')`.

The global RolesGuard checks the authenticated user's role and rejects customers before the deletion operation can execute.

The request was repeated with a refreshed customer access token to confirm that the 403 response was caused by authorization rather than an expired token.

**Result:** PASS. Customers cannot permanently delete orders through this endpoint.
![Customer Delete Forbidden Test](./security-screenshots/05-customer-delete-forbidden.png)

### Attack 6 - Missing Authentication (API2)

Requested:

`GET /api/v1/auth/me`

without an Authorization header.

The API returned HTTP 401 Unauthorized.

**Result:** PASS.
![Missing Authentication Test](./security-screenshots/06-missing-authentication.png)

### Attack 7 - Expired Access Token (API2)

Generated an expired JWT access token and requested the protected endpoint.

The API returned HTTP 401 Unauthorized.

**Result:** PASS.
![Expired Access Token Test](./security-screenshots/07-expired-access-token.png)

### Attack 8 - Swagger in Production (API8, API9)

Started the application with:

`NODE_ENV=production`

Then requested:

`GET /docs`

The API returned HTTP 404 Not Found.

**Result:** PASS.
![Swagger Disabled in Production Test](./security-screenshots/08-swagger-disabled-production.png)

### Attack 9 - Untrusted CORS Origin (API8)

Sent an OPTIONS preflight request using:

`Origin: https://evil.example`

The API returned HTTP 204 No Content but did not include an `Access-Control-Allow-Origin` header for the untrusted origin.

A browser enforcing CORS will block the frontend from accessing the response.

**Result:** PASS for browser CORS enforcement.
![Untrusted CORS Origin Test](./security-screenshots/09-untrusted-cors-origin.png)

### Attack 10 - Internal Server Error (API8)

Temporarily added a test endpoint that deliberately threw a JavaScript error.

The API returned:

- HTTP 500 Internal Server Error
- Message: `Internal server error`
- No stack trace in the response.
- No internal error details exposed.

The temporary endpoint was subsequently removed and verified to return HTTP 404.

**Result:** PASS.
![Internal Server Error Test](./security-screenshots/10-internal-server-error.png)

## 3. Final Automated Verification

After completing the security tests and updating the order deletion authorization, the project was verified.

| Verification            | Result     |
| ----------------------- | ---------- |
| Test suites             | 10 passed  |
| Automated tests         | 76 passed  |
| Failed tests            | 0          |
| Build                   | Successful |
| Temporary test endpoint | Removed    |

## 4. Conclusion

The Addis Eats API successfully passed all ten manual security checks.

The customer order deletion authorization issue was resolved by restricting permanent deletion to users with the `staff` role. A customer attempting to delete an order now receives HTTP 403 Forbidden.

The automated test suite also passed all 76 tests, and the NestJS production build completed successfully.

**Overall:** All 10 manual security checks passed, all 76 automated tests passed, and the production build completed successfully.

---

# Day 73 - Additional API Security Assessment

**Assessment date:** December 16, 2026

This section records three additional security tests performed after introducing the dish update and restaurant menu endpoints.

## 5. Additional Security Attack Results

| #   | Attack                                           | Expected Result       | Actual Result                                            | Status |
| --- | ------------------------------------------------ | --------------------- | -------------------------------------------------------- | ------ |
| 11  | Restaurant edits another restaurant's dish       | 404                   | 404 Not Found — Dish not found                           | PASS   |
| 12  | Dish update mass assignment using `restaurantId` | 400                   | 400 Bad Request — property restaurantId should not exist | PASS   |
| 13  | Enumerate restaurant menus using IDs 1–200       | No HTTP 500 responses | All 200 requests completed without HTTP 500              | PASS   |

### Attack 11 - Cross-Restaurant Dish Edit

Authenticated as Restaurant 1 and attempted to update a dish belonging to another restaurant.

Request:

`PATCH /api/v1/dishes/3`

Request body:

```json
{
  "priceSantim": 1
}
```

**Result:** PASS. Restaurant 1 cannot edit another restaurant's dish.

### Attack 12 - Dish Update Mass Assignment

Attempted to update a dish while supplying an unauthorized `restaurantId` property.

Request:

`PATCH /api/v1/dishes/3`

Request body:

```json
{
  "priceSantim": 500,
  "restaurantId": 9
}
```

The API returned HTTP 400 Bad Request with the message:

`property restaurantId should not exist`

**Result:** PASS. The validation pipeline rejects unauthorized properties and prevents changing dish ownership through mass assignment.

### Attack 13 - Restaurant Menu Enumeration

Sent sequential GET requests for restaurant IDs 1 through 200.

Request pattern:

`GET /api/v1/restaurants/{id}/dishes`

Observed behavior:

- Existing restaurant IDs returned HTTP 200 with menu data.
- Nonexistent restaurant IDs returned HTTP 404.
- All 200 requests completed.
- No request returned HTTP 500.

**Result:** PASS. Restaurant menu enumeration did not produce internal server errors.

## 6. Day 73 Conclusion

All three additional security tests passed.

Combined with the ten original Day63 security checks, the project passed 13 documented manual security attacks.

**Overall:** All 13 manual security attacks passed.

```

```
