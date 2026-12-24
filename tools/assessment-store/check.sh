#!/usr/bin/env bash
# Checks that the report store is alive by reading back the permanent sample report.
# Run from the repo root. Pass another code to see what a failure looks like.
# shortcut: tests reading only, saving is covered by the REPORT NOT SAVED email
set -euo pipefail
code="${1:-472db439}"
url=$(grep -o "https://script.google.com/macros[^']*" src/pages/training/assessment/engine.js)
reply=$(curl -sSL --max-time 30 --retry 3 --retry-delay 10 --retry-all-errors "$url?code=$code" || true)
if [[ "$reply" == *'"name":"Sample for the daily check"'* ]]; then
  echo "Report store OK"
else
  echo "::error::Assessment report store is not working. New reports may only reach Winnie by email."
  echo "Reply was: ${reply:0:300}"
  exit 1
fi
