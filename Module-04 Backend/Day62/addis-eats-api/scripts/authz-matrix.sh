#!/usr/bin/env bash

set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:3000/api/v1}"

PASS=0
FAIL=0
TOTAL=0

CUSTOMER_TOKEN=""
COURIER_TOKEN=""
STAFF_TOKEN=""
RESTAURANT_TOKEN=""

TEMP_ORDER_1=""
TEMP_ORDER_2=""
TEMP_ORDER_3=""
TEMP_ORDER_4=""

BODY_FILE="$(mktemp)"

cleanup() {
  rm -f "$BODY_FILE"
}

trap cleanup EXIT

login() {
  local email="$1"
  local password="$2"
  local response
  local token

  response=$(curl -sS -X POST "$BASE_URL/auth/login" \
    -H "Content-Type: application/json" \
    -d "{\"email\":\"$email\",\"password\":\"$password\"}")

  token=$(printf '%s' "$response" | node -e "
    let data = '';
    process.stdin.on('data', chunk => data += chunk);
    process.stdin.on('end', () => {
      try {
        const json = JSON.parse(data);
        process.stdout.write(json.accessToken || '');
      } catch {
        process.stdout.write('');
      }
    });
  ")

  if [[ -z "$token" ]]; then
    echo "ERROR: Login failed for $email"
    echo "Response: $response"
    exit 1
  fi

  printf '%s' "$token"
}

create_pending_order() {
  local token="$1"
  local response
  local order_id

  response=$(curl -sS -X POST "$BASE_URL/orders" \
    -H "Authorization: Bearer $token" \
    -H "Content-Type: application/json" \
    -d '{
      "restaurantId": 1,
      "customerName": "Authorization Matrix Test",
      "area": "Bole",
      "dishes": [
        {
          "name": "Matrix Test Dish",
          "priceSantim": 10000
        }
      ]
    }')

  order_id=$(printf '%s' "$response" | node -e "
    let data = '';
    process.stdin.on('data', chunk => data += chunk);
    process.stdin.on('end', () => {
      try {
        const json = JSON.parse(data);
        process.stdout.write(String(json.id || ''));
      } catch {
        process.stdout.write('');
      }
    });
  ")

  if [[ -z "$order_id" ]]; then
    echo "ERROR: Could not create a test order."
    echo "Response: $response"
    exit 1
  fi

  # The API uses Date.now() for order IDs. This avoids ID collisions.
  sleep 1

  printf '%s' "$order_id"
}

check() {
  local rule="$1"
  local description="$2"
  local token="$3"
  local method="$4"
  local endpoint="$5"
  local expected="$6"
  local data="${7:-}"
  local actual

  TOTAL=$((TOTAL + 1))

  if [[ -n "$data" ]]; then
    actual=$(curl -sS -o "$BODY_FILE" -w "%{http_code}" \
      -X "$method" "$BASE_URL$endpoint" \
      -H "Authorization: Bearer $token" \
      -H "Content-Type: application/json" \
      -d "$data")
  else
    actual=$(curl -sS -o "$BODY_FILE" -w "%{http_code}" \
      -X "$method" "$BASE_URL$endpoint" \
      -H "Authorization: Bearer $token")
  fi

  if [[ "$actual" == "$expected" ]]; then
    PASS=$((PASS + 1))
    printf 'PASS | Rule %s | %-55s | HTTP %s\n' \
      "$rule" "$description" "$actual"
  else
    FAIL=$((FAIL + 1))
    printf 'FAIL | Rule %s | %-55s | expected %s, got %s\n' \
      "$rule" "$description" "$expected" "$actual"
    if [[ -s "$BODY_FILE" ]]; then
      printf '       Response: '
      cat "$BODY_FILE"
      printf '\n'
    fi
  fi
}

echo "Logging in as the four roles..."

CUSTOMER_TOKEN=$(login "customer1@addiseats.com" "Customer@1")
COURIER_TOKEN=$(login "courier@addiseats.com" "Courier@123")
STAFF_TOKEN=$(login "admin@addiseats.com" "Admin@123")
RESTAURANT_TOKEN=$(login "restaurant@addiseats.com" "Restaurant@123")

echo "Creating four temporary pending orders..."

TEMP_ORDER_1=$(create_pending_order "$CUSTOMER_TOKEN")
TEMP_ORDER_2=$(create_pending_order "$CUSTOMER_TOKEN")
TEMP_ORDER_3=$(create_pending_order "$CUSTOMER_TOKEN")
TEMP_ORDER_4=$(create_pending_order "$CUSTOMER_TOKEN")

echo
echo "Running the 24 authorization checks..."
echo

# Rule 1: Staff may read any order.
check 1 "Customer reads another customer's order" "$CUSTOMER_TOKEN" GET "/orders/2" 404
check 1 "Courier reads an unassigned order" "$COURIER_TOKEN" GET "/orders/2" 404
check 1 "Staff reads another customer's order" "$STAFF_TOKEN" GET "/orders/2" 200
check 1 "Restaurant reads an order outside its read policy" "$RESTAURANT_TOKEN" GET "/orders/2" 404

# Rule 2: A customer reads their own order.
check 2 "Customer reads their own order" "$CUSTOMER_TOKEN" GET "/orders/1" 200
check 2 "Courier reads an order not assigned to them" "$COURIER_TOKEN" GET "/orders/1" 404
check 2 "Staff reads a customer's order" "$STAFF_TOKEN" GET "/orders/1" 200
check 2 "Restaurant reads an order outside its read policy" "$RESTAURANT_TOKEN" GET "/orders/1" 404

# Rule 3: A customer cancels their own pending order.
check 3 "Customer cancels their own pending order" "$CUSTOMER_TOKEN" DELETE "/orders/$TEMP_ORDER_1" 204
check 3 "Courier cannot cancel a customer's order" "$COURIER_TOKEN" DELETE "/orders/$TEMP_ORDER_2" 403
check 3 "Staff bypasses the order cancellation policy" "$STAFF_TOKEN" DELETE "/orders/$TEMP_ORDER_3" 204
check 3 "Restaurant cannot cancel a customer's order" "$RESTAURANT_TOKEN" DELETE "/orders/$TEMP_ORDER_4" 403

# Rule 4: A courier updates status only on assigned orders.
check 4 "Customer cannot update order status" "$CUSTOMER_TOKEN" PATCH "/orders/9/status" 403 '{"status":"delivered"}'
check 4 "Assigned courier updates an assigned order" "$COURIER_TOKEN" PATCH "/orders/9/status" 200 '{"status":"delivered"}'
check 4 "Staff bypasses the order status policy" "$STAFF_TOKEN" PATCH "/orders/3/status" 200 '{"status":"on_the_way"}'
check 4 "Restaurant cannot update another restaurant's order" "$RESTAURANT_TOKEN" PATCH "/orders/9/status" 403 '{"status":"delivered"}'

# Rule 5: A courier may only move ON_THE_WAY to DELIVERED.
check 5 "Customer cannot deliver an order" "$CUSTOMER_TOKEN" PATCH "/orders/4/status" 403 '{"status":"delivered"}'
check 5 "Courier delivers an assigned ON_THE_WAY order" "$COURIER_TOKEN" PATCH "/orders/4/status" 200 '{"status":"delivered"}'
check 5 "Staff bypasses the courier transition policy" "$STAFF_TOKEN" PATCH "/orders/8/status" 200 '{"status":"on_the_way"}'
check 5 "Restaurant cannot deliver a courier's order" "$RESTAURANT_TOKEN" PATCH "/orders/4/status" 403 '{"status":"delivered"}'

# Rule 6: A restaurant edits dishes only on its own menu.
check 6 "Customer cannot edit a dish" "$CUSTOMER_TOKEN" PATCH "/dishes/1" 403 '{"name":"Matrix Test Dish"}'
check 6 "Courier cannot edit a dish" "$COURIER_TOKEN" PATCH "/dishes/1" 403 '{"name":"Matrix Test Dish"}'
check 6 "Staff cannot edit a dish without restaurant role" "$STAFF_TOKEN" PATCH "/dishes/1" 403 '{"name":"Matrix Test Dish"}'
check 6 "Restaurant edits a dish on its own menu" "$RESTAURANT_TOKEN" PATCH "/dishes/1" 200 '{"name":"Matrix Test Dish"}'

echo
echo "========================================"
echo "Total checks: $TOTAL"
echo "Passed:       $PASS"
echo "Failed:       $FAIL"
echo "========================================"

if [[ "$TOTAL" -eq 24 && "$PASS" -eq 24 && "$FAIL" -eq 0 ]]; then
  echo "SUCCESS: All 24 authorization checks passed."
  exit 0
else
  echo "FAILURE: Review the failed checks above."
  exit 1
fi
