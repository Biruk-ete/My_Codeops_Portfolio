# WebSocket Events

## 1. Overview

The Addis Eats API uses Socket.IO through the NestJS WebSocket Gateway to provide real-time order updates and restaurant notifications.

- **Namespace:** `/orders`
- **Authentication:** JWT access token
- **Authentication method:** Socket.IO handshake
- **Transport:** WebSocket with polling fallback
- **REST API:** Source of truth for order information

Clients must provide a valid access token when connecting.

Example:

```javascript
const socket = io('http://localhost:3000/orders', {
  auth: {
    token: accessToken,
  },
});
```

Invalid, expired, or missing access tokens cause the connection to be rejected.

## 2. Rooms

The gateway uses rooms to organize connected clients.

| Room                        | Purpose                           | How clients join                         |
| --------------------------- | --------------------------------- | ---------------------------------------- |
| `user:{userId}`             | User-specific notifications       | Automatically after authentication       |
| `restaurant:{restaurantId}` | Restaurant-specific notifications | Automatically for restaurant users       |
| `order:{orderId}`           | Updates for a specific order      | After an authorized `watchOrder` request |

Joining an order room requires authorization through `OrderPolicy`.

Room membership does not automatically grant permission to access an order.

## 3. Client-to-Server Events

### 3.1 `watchOrder`

**Purpose:** Request real-time updates for a specific order.

**Payload:**

```json
{
  "orderId": 4
}
```

**When it is emitted:**

- After a client connects.
- When a client selects an order to watch.
- After reconnecting to restore access to a previously watched order.

**Server behavior:**

1. Validates the order ID.
2. Retrieves the requested order.
3. Checks whether the authenticated user can read the order using `OrderPolicy`.
4. Joins the client to `order:{orderId}` if authorized.
5. Returns a response or an error.

**Successful response:**

```json
{
  "orderId": 4
}
```

**Error response:**

The server emits an `exception` event when a request is rejected.

For inaccessible or nonexistent orders, the message is:

`Not found`

This prevents unauthorized users from discovering whether another customer's order exists.

## 4. Server-to-Client Events

### 4.1 `order.status_changed`

**Purpose:** Notify clients when an order's status changes.

**Payload:**

```json
{
  "orderId": 4,
  "previousStatus": "on_the_way",
  "status": "delivered"
}
```

**When it is emitted:**

After `OrdersService` successfully updates an order to a permitted new status.

**Delivery:**

The gateway broadcasts the event to the corresponding room:

`order:{orderId}`

**Implementation flow:**

1. The REST controller receives an order status update request.
2. `OrdersService` validates the status transition.
3. `OrdersService` emits the `ORDER_STATUS_CHANGED` application event.
4. `OrdersGateway` listens for the application event.
5. The gateway broadcasts `order.status_changed` to the order room.

`OrdersService` does not depend on `OrdersGateway`. This keeps business logic separate from WebSocket communication.

### 4.2 `order.created`

**Purpose:** Notify a restaurant when a new order is placed for it.

**Payload:**

```json
{
  "orderId": 10,
  "restaurantId": 2,
  "customerName": "Customer One",
  "area": "Bole",
  "dishes": [
    {
      "name": "Doro Wat",
      "priceSantim": 25000
    }
  ],
  "totalSantim": 25000
}
```

**When it is emitted:**

After `OrdersService` successfully saves a newly created order.

**Delivery:**

The gateway broadcasts the event only to the corresponding restaurant room:

`restaurant:{restaurantId}`

For example, an order for restaurant 2 is sent to `restaurant:2`, not `restaurant:1`.

**Implementation flow:**

1. The REST controller receives a new order request.
2. `OrdersService` creates and saves the order.
3. `OrdersService` emits the `ORDER_CREATED` application event.
4. `OrdersGateway` listens for the application event.
5. The gateway broadcasts `order.created` to the matching restaurant room.

`OrdersService` does not depend on `OrdersGateway`. The event emitter keeps order creation separate from WebSocket communication.

## 5. Connection and Authentication

When a client connects:

1. The client connects to the `/orders` namespace.
2. The gateway retrieves the access token from the handshake.
3. The gateway verifies the token.
4. The authenticated user is stored in `client.data.user`.
5. The client joins its user room.
6. Restaurant users also join their restaurant room.

Only valid access tokens are accepted. Refresh tokens are not accepted for WebSocket authentication.

## 6. Reconnection Behavior

When a WebSocket connection is lost:

1. The client reconnects using its access token.
2. The gateway authenticates the new connection again.
3. The client automatically joins its user room.
4. The client requests access to its previously watched order again.
5. The client fetches the latest order information through the REST API.

WebSocket events are not a permanent event history. A client may miss events while disconnected.

Therefore, the REST API must be used to retrieve the latest order state after reconnection.

**Example:**

```javascript
socket.on('connect', async () => {
  socket.emit('watchOrder', { orderId });

  const response = await fetch(`/api/v1/orders/${orderId}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  const latestOrder = await response.json();
});
```

## 7. Security Considerations

- Only JWT access tokens are accepted.
- Tokens are verified during the WebSocket handshake.
- Invalid or expired tokens are rejected.
- Order room membership requires an authorization check.
- Restaurant users automatically join only their assigned restaurant room.
- New order events are sent only to the matching restaurant room.
- Room names do not provide authorization by themselves.
- Inaccessible and nonexistent orders return the same `Not found` message.
- REST endpoints remain the authoritative source of order information.

## 8. Testing Results

The following behaviors have been tested:

| Test scenario                                                   | Result |
| --------------------------------------------------------------- | ------ |
| Valid access token connects                                     | Passed |
| Missing access token is rejected                                | Passed |
| Invalid access token is rejected                                | Passed |
| Authenticated user joins user room                              | Passed |
| Restaurant user joins restaurant room                           | Passed |
| Authorized user watches an order                                | Passed |
| Unauthorized user cannot watch another customer's order         | Passed |
| Invalid order ID is rejected                                    | Passed |
| Order status change is broadcast to its room                    | Passed |
| New order event is broadcast to its matching restaurant room    | Passed |
| New order event does not target another restaurant room         | Passed |
| Courier updates assigned order from `on_the_way` to `delivered` | Passed |
| Client reconnects and watches the order again                   | Passed |
| Client fetches latest order state after reconnecting            | Passed |

The automated order test suite currently passes all 38 tests.

## 9. Current Implementation Scope

The implemented functionality includes:

- WebSocket authentication.
- User and restaurant room membership.
- Authorized order room membership.
- Real-time order status notifications.
- Restaurant-specific new-order notifications.
- Application event handling.
- Client reconnection and REST state recovery.

Multi-instance Redis adapter support is not included. The current implementation targets a single API instance.
