# Addis Eats API — Day 74 Demonstration

**Project:** Addis Eats API  
**Day:** 74  
**Purpose:** Demonstrate the main backend features and security controls.  
**Target duration:** Under 10 minutes.

## 1. Prerequisites

Before starting:

- Open the project directory: `Day74/addis-eats-api`.
- Ensure Docker is running.
- Ensure the `addis-eats-redis` container is running.
- Confirm `.env` uses the correct Redis host and port. The current development setup uses `localhost:6380`.
- Use Git Bash for the commands below.
- Do not share access tokens or passwords during the demonstration.

Check Redis:

```bash
docker ps --filter name=addis-eats-redis
```

If the container is stopped:

```bash
docker start addis-eats-redis
```

## 2. Start the application

Run the seed validation and start the development server:

```bash
npm run seed && npm run start:dev
```

Expected result:

- Seed validation completes successfully.
- NestJS starts successfully.
- The API is available at `http://localhost:3000`.
- Swagger documentation is available at `http://localhost:3000/docs`.

**Important:** The seed script validates the sample users, restaurants, dishes, orders, and relationships using temporary in-memory repositories. It does not populate the running API. The application initializes its own in-memory data.

## 3. Authenticate as Customer 1 and Customer 2

Open a second Git Bash terminal.

Login as Customer 1:

```bash
curl -sS -X POST http://localhost:3000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "customer1@addiseats.com",
    "password": "Customer@1"
  }'
```

Copy the returned access token into a local shell variable:

```bash
CUSTOMER1_TOKEN="PASTE_CUSTOMER1_ACCESS_TOKEN_HERE"
```

Login as Customer 2:

```bash
curl -sS -X POST http://localhost:3000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "customer2@addiseats.com",
    "password": "Customer@2"
  }'
```

Set the second token:

```bash
CUSTOMER2_TOKEN="PASTE_CUSTOMER2_ACCESS_TOKEN_HERE"
```

Do not paste tokens into documentation, screenshots, or public websites.

## 4. Create an order and demonstrate request tracing

Create an order as Customer 1:

```bash
curl -i -X POST http://localhost:3000/api/v1/orders \
  -H "Authorization: Bearer $CUSTOMER1_TOKEN" \
  -H "Content-Type: application/json" \
  -H "X-Request-Id: day74-demo-order-001" \
  -d '{
    "restaurantId": 1,
    "customerName": "Day 74 Demo Customer",
    "area": "Bole",
    "dishes": [
      {
        "dishId": 1
      }
    ]
  }'
```

Expected result:

- HTTP `201 Created`.
- The response contains the newly created order.
- Copy the returned order ID.

Set the order ID:

```bash
ORDER_ID="PASTE_RETURNED_ORDER_ID_HERE"
```

Show the application terminal and find the request ID:

```text
day74-demo-order-001
```

Explain that the same request ID is propagated through order creation, notification queueing, and background processing.

## 5. Demonstrate order ownership protection

Try to access Customer 1's order using Customer 2's token:

```bash
curl -i http://localhost:3000/api/v1/orders/$ORDER_ID \
  -H "Authorization: Bearer $CUSTOMER2_TOKEN"
```

Expected result:

```text
HTTP 404 Not Found
```

Explain that the API hides another customer's order rather than revealing that the resource exists.

## 6. Demonstrate malicious image upload protection

Login as the restaurant account:

```bash
curl -sS -X POST http://localhost:3000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "restaurant@addiseats.com",
    "password": "Restaurant@123"
  }'
```

Set the returned access token:

```bash
RESTAURANT_TOKEN="PASTE_RESTAURANT_ACCESS_TOKEN_HERE"
```

Create a PHP file:

```bash
printf '<?php echo "not an image"; ?>' > shell.php
```

Upload it while claiming it is a JPEG:

```bash
curl -i -X POST http://localhost:3000/api/v1/dishes/1/image \
  -H "Authorization: Bearer $RESTAURANT_TOKEN" \
  -F "file=@shell.php;type=image/jpeg;filename=shell.jpg"
```

Expected result:

```text
HTTP 422 Unprocessable Entity
```

Expected error:

```text
Invalid image content
```

Explain that the API checks the actual file signature using `file-type`, not just the supplied MIME type or filename. Invalid image content is rejected before storage.

Remove the test file:

```bash
rm shell.php
```

## 7. Demonstrate a live WebSocket dish update

The project does not contain a separate tablet application. This step uses a small Socket.IO client to simulate a restaurant tablet receiving the `dish.updated` event.

Run this command in the second terminal:

```bash
node <<'NODE'
const { io } = require('socket.io-client');

async function main() {
  const baseUrl = 'http://localhost:3000/api/v1';

  const loginResponse = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'restaurant@addiseats.com',
      password: 'Restaurant@123',
    }),
  });

  if (!loginResponse.ok) {
    throw new Error(`Login failed: ${loginResponse.status}`);
  }

  const { accessToken } = await loginResponse.json();

  const socket = io('http://localhost:3000/orders', {
    auth: { token: accessToken },
  });

  try {
    await new Promise((resolve, reject) => {
      socket.once('connect', resolve);
      socket.once('connect_error', reject);
    });

    console.log('Simulated tablet connected.');

    const eventPromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error('Timed out waiting for dish.updated')),
        8000,
      );

      socket.once('dish.updated', (event) => {
        clearTimeout(timeout);
        resolve(event);
      });
    });

    const updateResponse = await fetch(`${baseUrl}/dishes/1`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'Special Doro Wat',
      }),
    });

    console.log('Dish update status:', updateResponse.status);

    if (!updateResponse.ok) {
      throw new Error('Dish update failed.');
    }

    const event = await eventPromise;

    console.log('Received WebSocket event:');
    console.log(event);
  } finally {
    socket.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
NODE
```

Expected result:

- The simulated tablet connects successfully.
- The dish update returns HTTP `200`.
- The client receives the `dish.updated` event.

Explain that the restaurant room receives the update through the WebSocket gateway.

## 8. Demonstrate background email processing

Show the application terminal and identify the notification queue and worker logs.

Check generated email files:

```bash
ls -lt tmp/mail | head
```

Explain the flow:

1. An order is created.
2. A confirmation notification is queued.
3. The background worker processes the job.
4. The console mailer generates an HTML email file.

The request ID in the logs helps trace the operation across these stages.

## 9. Run the API integration tests

Keep the API running in the first terminal.

Run this command in the second terminal:

```bash
npm run test:api
```

Expected verified result:

- 21 requests executed.
- 21 test scripts executed.
- 24 assertions.
- 0 failures.

Explain that Newman runs the Postman collection automatically and verifies the main API integration flows.

## 10. Final quality verification

The following checks have already passed:

| Check            | Verified result                                   |
| ---------------- | ------------------------------------------------- |
| Unit tests       | 388 passed, 1 skipped                             |
| TypeScript       | Passed                                            |
| Production build | Passed                                            |
| Lint             | 0 errors, 99 warnings                             |
| Newman           | 21 requests, 24 assertions, 0 failures            |
| OpenAPI          | 25 paths, 31 operations                           |
| Request tracing  | Verified across order and notification processing |

## 11. Demonstration fallback

If a live demonstration step fails:

1. Show the repository structure.
2. Open `README.md` and explain the setup.
3. Show `docs/DESIGN.md` and the architecture.
4. Show `docs/GAPS.md` and explain known limitations.
5. Show the latest successful test results.

Do not claim a feature works if the live demonstration does not verify it.

## 12. Rehearsal checklist

Complete the demonstration twice before the assessment.

- [ ] First rehearsal completed in under 10 minutes.
- [ ] Second rehearsal completed in under 10 minutes.
- [ ] Redis and the API start successfully.
- [ ] Both customer logins work.
- [ ] Order creation and ownership protection work.
- [ ] Invalid image upload returns 422.
- [ ] Simulated tablet receives `dish.updated`.
- [ ] Background email output is visible.
- [ ] Newman tests pass.

**Completion condition:** Both rehearsals finish successfully, and all demonstrated results match the expected outcomes above.
