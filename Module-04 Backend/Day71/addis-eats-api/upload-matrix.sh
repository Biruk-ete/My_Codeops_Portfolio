#!/usr/bin/env bash

BASE_URL="http://localhost:3000/api/v1"
DISH_URL="$BASE_URL/dishes/1/image"

if [[ -z "${RESTAURANT_TOKEN:-}" ]]; then
  echo "Please set RESTAURANT_TOKEN before running this script."
  exit 1
fi

passed=0
failed=0

run_case() {
  name="$1"
  expected="$2"
  shift 2

  actual=$(curl -sS -o /dev/null -w '%{http_code}' "$@")

  if [[ "$actual" == "$expected" ]]; then
    echo "PASS: $name — HTTP $actual"
    ((passed += 1))
  else
    echo "FAIL: $name — expected $expected, received $actual"
    ((failed += 1))
  fi
}

run_case "Valid JPEG" 201 \
  -X POST "$DISH_URL" \
  -H "Authorization: Bearer $RESTAURANT_TOKEN" \
  -F "file=@gps-test.jpg;type=image/jpeg"

run_case "Valid PNG" 201 \
  -X POST "$DISH_URL" \
  -H "Authorization: Bearer $RESTAURANT_TOKEN" \
  -F "file=@test-upload.png;type=image/png"

run_case "Valid WebP" 201 \
  -X POST "$DISH_URL" \
  -H "Authorization: Bearer $RESTAURANT_TOKEN" \
  -F "file=@test-upload.webp;type=image/webp"

run_case "Oversized image" 413 \
  -X POST "$DISH_URL" \
  -H "Authorization: Bearer $RESTAURANT_TOKEN" \
  -F "file=@large-upload.bin;type=image/jpeg"

run_case "PDF renamed to JPG" 422 \
  -X POST "$DISH_URL" \
  -H "Authorization: Bearer $RESTAURANT_TOKEN" \
  -F "file=@fake-pdf.jpg;type=image/jpeg"

run_case "PHP renamed to JPG" 422 \
  -X POST "$DISH_URL" \
  -H "Authorization: Bearer $RESTAURANT_TOKEN" \
  -F "file=@fake.jpg;type=image/jpeg"

run_case "Missing file" 400 \
  -X POST "$DISH_URL" \
  -H "Authorization: Bearer $RESTAURANT_TOKEN"

run_case "Wrong multipart field" 400 \
  -X POST "$DISH_URL" \
  -H "Authorization: Bearer $RESTAURANT_TOKEN" \
  -F "photo=@test-upload.png;type=image/png"

run_case "No authentication" 401 \
  -X POST "$DISH_URL" \
  -F "file=@test-upload.png;type=image/png"

echo
echo "Results: $passed passed, $failed failed out of 9"

[[ "$failed" -eq 0 ]]
