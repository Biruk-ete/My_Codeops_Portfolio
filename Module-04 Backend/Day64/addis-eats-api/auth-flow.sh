#!/usr/bin/env bash

set -euo pipefail

API="http://localhost:3000/api/v1"
EMAIL="auth-flow-$(date +%s)@example.com"
PASSWORD="FlowTest@123"

HTTP_STATUS=""
HTTP_BODY=""

request() {
  local response

  response=$(curl -sS -w '\n%{http_code}' "$@")
  HTTP_STATUS="${response##*$'\n'}"
  HTTP_BODY="${response%$'\n'*}"
}

check_status() {
  if [[ "$HTTP_STATUS" != "$1" ]]; then
    echo "FAILED: Expected HTTP $1, received $HTTP_STATUS"
    exit 1
  fi

  echo "PASSED: HTTP $1"
}

extract_token() {
  printf '%s' "$1" | node -e "
    let data = '';
    process.stdin.on('data', chunk => data += chunk);
    process.stdin.on('end', () => {
      const response = JSON.parse(data);
      process.stdout.write(response.$2 || '');
    });
  "
}

check_no_hashes() {
  printf '%s' "$1" | node -e "
    let data = '';
    process.stdin.on('data', chunk => data += chunk);
    process.stdin.on('end', () => {
      const response = JSON.parse(data);
      const json = JSON.stringify(response);

      if (/passwordHash|refreshTokenHash|\\\$argon2/i.test(json)) {
        process.exit(1);
      }
    });
  "
}

echo "1. Register a customer"

request -X POST "$API/auth/register" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}"

check_status 201
check_no_hashes "$HTTP_BODY"

echo "2. Reject duplicate registration"

request -X POST "$API/auth/register" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}"

check_status 409

echo "3. Log in"

request -X POST "$API/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}"

check_status 200

ACCESS_TOKEN=$(extract_token "$HTTP_BODY" accessToken)
REFRESH_TOKEN=$(extract_token "$HTTP_BODY" refreshToken)

if [[ -z "$ACCESS_TOKEN" || -z "$REFRESH_TOKEN" ]]; then
  echo "FAILED: Login did not return both tokens"
  exit 1
fi

echo "PASSED: Both tokens received"

echo "4. Access the protected profile"

request "$API/auth/me" \
  -H "Authorization: Bearer $ACCESS_TOKEN"

check_status 200
check_no_hashes "$HTTP_BODY"

echo "5. Reject access to orders without a token"

request "$API/orders"

check_status 401

echo "6. Allow public restaurant access"

request "$API/restaurants"

check_status 200

echo "7. Refresh tokens"

OLD_REFRESH_TOKEN="$REFRESH_TOKEN"

request -X POST "$API/auth/refresh" \
  -H "Content-Type: application/json" \
  -d "{\"refreshToken\":\"$OLD_REFRESH_TOKEN\"}"

check_status 200

NEW_ACCESS_TOKEN=$(extract_token "$HTTP_BODY" accessToken)
NEW_REFRESH_TOKEN=$(extract_token "$HTTP_BODY" refreshToken)

if [[ -z "$NEW_ACCESS_TOKEN" || -z "$NEW_REFRESH_TOKEN" ]]; then
  echo "FAILED: Refresh did not return both tokens"
  exit 1
fi

echo "PASSED: New tokens received"

echo "8. Reject reuse of the old refresh token"

request -X POST "$API/auth/refresh" \
  -H "Content-Type: application/json" \
  -d "{\"refreshToken\":\"$OLD_REFRESH_TOKEN\"}"

check_status 401

unset ACCESS_TOKEN REFRESH_TOKEN OLD_REFRESH_TOKEN
unset NEW_ACCESS_TOKEN NEW_REFRESH_TOKEN

echo
echo "All authentication flow checks passed."
