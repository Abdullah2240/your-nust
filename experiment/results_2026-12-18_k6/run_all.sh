#!/bin/bash
D="$(cd "$(dirname "$0")" && pwd)"
cd "$D"
for s in low normal peak; do
  echo "$s START $(date -u +%Y-%m-%dT%H:%M:%SZ)" >> windows.txt
  k6 run --no-color -e BASE_URL=https://yournust.duckdns.org -e SCENARIO=$s --summary-export=summary_$s.json --summary-trend-stats="avg,med,p(90),p(95),p(99),max" --out json=raw_$s.json loadtest.js > out_$s.txt 2>&1
  echo "$s END $(date -u +%Y-%m-%dT%H:%M:%SZ) exit=$?" >> windows.txt
  [ $s != peak ] && sleep 300
done
echo DONE >> windows.txt
