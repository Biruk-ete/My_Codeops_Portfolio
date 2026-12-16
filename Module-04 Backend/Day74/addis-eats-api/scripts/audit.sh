#!/usr/bin/env bash

set -uo pipefail

echo "=================================="
echo " Addis Eats - Day 70 Audit"
echo "=================================="

failures=0

count_matches() {
  local pattern="$1"
  local exclude_config="${2:-false}"

  local matches
  matches=$(grep -R -n -E "$pattern" src --include='*.ts' --exclude='*.spec.ts' 2>/dev/null || true)

  if [[ "$exclude_config" == "true" ]]; then
    matches=$(printf '%s\n' "$matches" | grep -v '^src/config/' || true)
  fi

  printf '%s\n' "$matches" | grep -c . || true
}

check_zero() {
  local name="$1"
  local pattern="$2"
  local exclude_config="${3:-false}"

  local count
  count=$(count_matches "$pattern" "$exclude_config")

  printf '%-42s %s\n' "$name" "$count"

  if [[ "$count" -gt 0 ]]; then
    failures=$((failures + 1))
  fi
}

check_minimum() {
  local name="$1"
  local pattern="$2"
  local minimum="$3"

  local count
  count=$(count_matches "$pattern")

  printf '%-42s %s\n' "$name" "$count"

  if [[ "$count" -lt "$minimum" ]]; then
    failures=$((failures + 1))
  fi
}

check_exact() {
  local name="$1"
  local pattern="$2"
  local expected="$3"

  local count
  count=$(count_matches "$pattern")

  printf '%-42s %s\n' "$name" "$count"

  if [[ "$count" -ne "$expected" ]]; then
    failures=$((failures + 1))
  fi
}

echo
echo "Forbidden patterns (expected: 0)"

check_zero "process.env outside config" 'process\.env' true
check_zero "forwardRef usage" 'forwardRef'
check_zero "ApiKeyGuard references" 'ApiKeyGuard'
check_zero "console.log usage" 'console\.log'
check_zero "console.warn usage" 'console\.warn'
check_zero "console.error usage" 'console\.error'
check_zero "TODO markers" 'TODO'
check_zero "FIXME markers" 'FIXME'

echo
echo "Required architecture (expected: present)"

check_exact "ConfigModule.forRoot registrations" 'ConfigModule\.forRoot' 1
check_exact "Environment validation registration" 'validate:.*validateEnvironment' 1
check_minimum "Queue processor decorators" '@Processor' 1
check_minimum "Scheduled job decorators" '@Cron' 1

echo
echo "----------------------------------"

if [[ "$failures" -eq 0 ]]; then
  echo "AUDIT PASSED: All 12 checks passed."
  exit 0
else
  echo "AUDIT FAILED: $failures check(s) failed."
  exit 1
fi
