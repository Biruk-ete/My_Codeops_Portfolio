#!/usr/bin/env bash

set -uo pipefail

BASE_URL="${BASE_URL:-http://localhost:3000/api/v1}"
DISH_URL="$BASE_URL/dishes/1/image"

PASS=0
FAIL=0
TOTAL=0
BODY_FILE="$(mktemp)"

cleanup() {
  rm -f "$BODY_FILE"
}
trap cleanup EXIT

if [[ -z "${RESTAURANT_TOKEN:-}" ]]; then
  echo "ERROR: Set RESTAURANT_TOKEN before running this script."
  exit 1
fi

check_upload() {
  local name="$1"
  local expected="$2"
  shift 2

  TOTAL=$((TOTAL + 1))

  local actual
  actual=$(curl -sS -o "$BODY_FILE" -w "%{http_code}" "$@")

  if [[ "$actual" == "$expected" ]]; then
    PASS=$((PASS + 1))
    printf 'PASS | %-35s | HTTP %s\n' "$name" "$actual"
  else
    FAIL=$((FAIL + 1))
    printf 'FAIL | %-35s | expected %s, got %s\n' \
      "$name" "$expected" "$actual"
    printf '       Response: '
    cat "$BODY_FILE"
    printf '\n'
  fi
}

echo "Running upload validation matrix..."
echo

check_upload "Valid JPEG" 201 \
  -X POST "$DISH_URL" \
  -H "Authorization: Bearer $RESTAURANT_TOKEN" \
  -F "file=@gps-test.jpg;type=image/jpeg"

check_upload "Valid PNG" 201 \
  -X POST "$DISH_URL" \
  -H "Authorization: Bearer $RESTAURANT_TOKEN" \
  -F "file=@test-upload.png;type=image/png"

check_upload "Valid WebP" 201 \
  -X POST "$DISH_URL" \
  -H "Authorization: Bearer $RESTAURANT_TOKEN" \
  -F "file=@test-upload.webp;type=image/webp"

check_upload "Oversized file" 413 \
  -X POST "$DISH_URL" \
  -H "Authorization: Bearer $RESTAURANT_TOKEN" \
  -F "file=@large-upload.bin;type=image/jpeg"

check_upload "PDF renamed to JPG" 422 \
  -X POST "$DISH_URL" \
  -H "Authorization: Bearer $RESTAURANT_TOKEN" \
  -F "file=@fake-pdf.jpg;type=image/jpeg"

check_upload "PHP renamed to JPG" 422 \
  -X POST "$DISH_URL" \
  -H "Authorization: Bearer $RESTAURANT_TOKEN" \
  -F "file=@fake.jpg;type=image/jpeg"

check_upload "Invalid text file" 422 \
  -X POST "$DISH_URL" \
  -H "Authorization: Bearer $RESTAURANT_TOKEN" \
  -F "file=@invalid-upload.txt;type=text/plain"

check_upload "Missing file" 400 \
  -X POST "$DISH_URL" \
  -H "Authorization: Bearer $RESTAURANT_TOKEN"

check_upload "Wrong multipart field" 400 \
  -X POST "$DISH_URL" \
  -H "Authorization: Bearer $RESTAURANT_TOKEN" \
  -F "photo=@test-upload.png;type=image/png"

check_upload "No authentication" 401 \
  -X POST "$DISH_URL" \
  -F "file=@test-upload.png;type=image/png"

echo
echo "========================================"
echo "Total:  $TOTAL"
echo "Passed: $PASS"
echo "Failed: $FAIL"
echo "========================================"

if [[ "$TOTAL" -eq 10 && "$PASS" -eq 10 && "$FAIL" -eq 0 ]]; then
  echo "SUCCESS: All ten upload checks passed."
  exit 0
else
  echo "FAILURE: Review the failed checks."
  exit 1
fi