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
TEMP_ORDER_5=""
TEMP_ORDER_6=""

BODY_FILE="$(mktemp)"
DISH_CHANGED=0

cleanup() {
  if [[ "$DISH_CHANGED" -eq 1 && -n "$RESTAURANT_TOKEN" ]]; then
    echo
    echo "Restoring the original dish name..."
    curl -sS -o /dev/null -X PATCH "$BASE_URL/dishes/1" \
      -H "Authorization: Bearer $RESTAURANT_TOKEN" \
      -H "Content-Type: application/json" \
      -d '{"name":"Doro Wat"}' || true
  fi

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
  local restaurant_id="$2"
  local dish_id="$3"
  local response
  local order_id

  response=$(curl -sS -X POST "$BASE_URL/orders" \
    -H "Authorization: Bearer $token" \
    -H "Content-Type: application/json" \
    -d "{
      \"restaurantId\": $restaurant_id,
      \"customerName\": \"Authorization Matrix Test\",
      \"area\": \"Bole\",
      \"dishes\": [{\"dishId\": $dish_id}]
    }")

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

echo "Creating six temporary pending orders..."

TEMP_ORDER_1=$(create_pending_order "$CUSTOMER_TOKEN" 1 1)
TEMP_ORDER_2=$(create_pending_order "$CUSTOMER_TOKEN" 1 1)
TEMP_ORDER_3=$(create_pending_order "$CUSTOMER_TOKEN" 1 1)
TEMP_ORDER_4=$(create_pending_order "$CUSTOMER_TOKEN" 1 1)
TEMP_ORDER_5=$(create_pending_order "$CUSTOMER_TOKEN" 2 3)
TEMP_ORDER_6=$(create_pending_order "$CUSTOMER_TOKEN" 1 1)

echo
echo "Running the authorization checks..."
echo

# Rule 1: Staff can read any order.
check 1 "Customer cannot read another customer's order" \
  "$CUSTOMER_TOKEN" GET "/orders/2" 404
check 1 "Courier cannot read an unassigned order" \
  "$COURIER_TOKEN" GET "/orders/2" 404
check 1 "Staff can read another customer's order" \
  "$STAFF_TOKEN" GET "/orders/2" 200
check 1 "Restaurant cannot read an order outside its read policy" \
  "$RESTAURANT_TOKEN" GET "/orders/2" 404

# Rule 2: A customer can read their own order.
check 2 "Customer can read their own order" \
  "$CUSTOMER_TOKEN" GET "/orders/1" 200
check 2 "Courier cannot read an unassigned order" \
  "$COURIER_TOKEN" GET "/orders/1" 404
check 2 "Staff can read a customer's order" \
  "$STAFF_TOKEN" GET "/orders/1" 200
check 2 "Restaurant cannot read an order outside its read policy" \
  "$RESTAURANT_TOKEN" GET "/orders/1" 404

# Rule 3: Cancellation uses PATCH /status, not DELETE.
check 3 "Customer cancels their own pending order" \
  "$CUSTOMER_TOKEN" PATCH "/orders/$TEMP_ORDER_1/status" 200 \
  '{"status":"cancelled"}'
check 3 "Restaurant cancels an order from its own restaurant" \
  "$RESTAURANT_TOKEN" PATCH "/orders/$TEMP_ORDER_2/status" 200 \
  '{"status":"cancelled"}'
check 3 "Courier cannot cancel a customer's order" \
  "$COURIER_TOKEN" PATCH "/orders/$TEMP_ORDER_3/status" 403 \
  '{"status":"cancelled"}'
check 3 "Staff bypasses the cancellation policy" \
  "$STAFF_TOKEN" PATCH "/orders/$TEMP_ORDER_4/status" 200 \
  '{"status":"cancelled"}'
check 3 "Restaurant cannot cancel another restaurant's order" \
  "$RESTAURANT_TOKEN" PATCH "/orders/$TEMP_ORDER_5/status" 403 \
  '{"status":"cancelled"}'

# Rule 4: Order status changes must follow the transition policy.
check 4 "Customer cannot update order status" \
  "$CUSTOMER_TOKEN" PATCH "/orders/3/status" 403 \
  '{"status":"on_the_way"}'
check 4 "Assigned courier moves PREPARING to ON_THE_WAY" \
  "$COURIER_TOKEN" PATCH "/orders/3/status" 200 \
  '{"status":"on_the_way"}'
check 4 "Staff bypasses the role policy for a valid transition" \
  "$STAFF_TOKEN" PATCH "/orders/$TEMP_ORDER_6/status" 200 \
  '{"status":"preparing"}'

# Rule 5: Only the assigned courier can deliver an ON_THE_WAY order.
check 5 "Customer cannot deliver another customer's order" \
  "$CUSTOMER_TOKEN" PATCH "/orders/4/status" 403 \
  '{"status":"delivered"}'
check 5 "Assigned courier delivers an ON_THE_WAY order" \
  "$COURIER_TOKEN" PATCH "/orders/4/status" 200 \
  '{"status":"delivered"}'
check 5 "Restaurant cannot deliver an order" \
  "$RESTAURANT_TOKEN" PATCH "/orders/9/status" 403 \
  '{"status":"delivered"}'

# Rule 6: Dish updates require the correct role and ownership.
check 6 "Customer cannot edit a dish" \
  "$CUSTOMER_TOKEN" PATCH "/dishes/1" 403 \
  '{"name":"Matrix Test Dish"}'
check 6 "Courier cannot edit a dish" \
  "$COURIER_TOKEN" PATCH "/dishes/1" 403 \
  '{"name":"Matrix Test Dish"}'

check 6 "Staff can edit a dish" \
  "$STAFF_TOKEN" PATCH "/dishes/1" 200 \
  '{"name":"Matrix Test Dish"}'

DISH_CHANGED=1

check 6 "Restaurant can edit a dish on its own menu" \
  "$RESTAURANT_TOKEN" PATCH "/dishes/1" 200 \
  '{"name":"Matrix Test Dish Updated"}'

check 6 "Restaurant cannot edit another restaurant's dish" \
  "$RESTAURANT_TOKEN" PATCH "/dishes/3" 404 \
  '{"name":"Unauthorized Dish Edit"}'

# Rule 7: Permanent order deletion is staff-only.
check 7 "Customer cannot permanently delete an order" \
  "$CUSTOMER_TOKEN" DELETE "/orders/$TEMP_ORDER_6" 403
check 7 "Staff can permanently delete an order" \
  "$STAFF_TOKEN" DELETE "/orders/$TEMP_ORDER_6" 204

echo
echo "Authorization matrix results"
echo "----------------------------"
echo "Total:  $TOTAL"
echo "Passed: $PASS"
echo "Failed: $FAIL"

if [[ "$FAIL" -eq 0 ]]; then
  echo "SUCCESS: All authorization checks passed."
else
  echo "FAILURE: Some authorization checks failed."
  exit 1
fi
