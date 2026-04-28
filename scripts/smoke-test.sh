#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${1:-http://localhost:3000}"
PASS=0
FAIL=0

green() { echo -e "\033[0;32m✓ $1\033[0m"; }
red()   { echo -e "\033[0;31m✗ $1\033[0m"; }

assert_status() {
  local description="$1"
  local expected="$2"
  local actual="$3"
  if [ "$actual" -eq "$expected" ]; then
    green "$description (HTTP $actual)"
    PASS=$((PASS + 1))
  else
    red "$description — expected HTTP $expected, got $actual"
    FAIL=$((FAIL + 1))
  fi
}

echo "Running smoke tests against $BASE_URL"
echo "────────────────────────────────────────"

# Health checks
STATUS=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/health/live")
assert_status "GET /health/live" 200 "$STATUS"

STATUS=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/health/ready")
assert_status "GET /health/ready" 200 "$STATUS"

STATUS=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/health")
assert_status "GET /health" 200 "$STATUS"

# Create a short URL
RESPONSE=$(curl -s -X POST "$BASE_URL/api/urls" \
  -H "Content-Type: application/json" \
  -d '{"originalUrl":"https://github.com","customCode":"smoke"}')
STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$BASE_URL/api/urls" \
  -H "Content-Type: application/json" \
  -d '{"originalUrl":"https://github.com/smoke2","customCode":"smoke2"}')
assert_status "POST /api/urls" 201 "$STATUS"

# Redirect
STATUS=$(curl -s -o /dev/null -w "%{http_code}" -L "$BASE_URL/smoke")
assert_status "GET /:code redirect" 200 "$STATUS"

# Stats
STATUS=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/api/urls/smoke/stats")
assert_status "GET /api/urls/:code/stats" 200 "$STATUS"

# List URLs
STATUS=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/api/urls")
assert_status "GET /api/urls" 200 "$STATUS"

# Invalid URL returns 400
STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$BASE_URL/api/urls" \
  -H "Content-Type: application/json" \
  -d '{"originalUrl":"not-a-url"}')
assert_status "POST /api/urls (invalid URL) → 400" 400 "$STATUS"

# Unknown code returns 404
STATUS=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/nonexistent999")
assert_status "GET /nonexistent → 404" 404 "$STATUS"

# Metrics endpoint
STATUS=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/metrics")
assert_status "GET /metrics" 200 "$STATUS"

echo "────────────────────────────────────────"
echo "Results: $PASS passed, $FAIL failed"

[ "$FAIL" -eq 0 ] && exit 0 || exit 1
