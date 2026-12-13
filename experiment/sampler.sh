#!/bin/sh
# Server-side sampler: one CSV line every 5 seconds. Stop it with: pkill -f sampler.sh
# columns: epoch, cpu_busy_pct, mem_used_mb, mem_avail_mb, containers
echo "epoch,cpu_busy_pct,mem_used_mb,mem_avail_mb,containers" > /tmp/samples.csv
prev=$(awk '/^cpu /{print $2+$3+$4+$7+$8+$9, $2+$3+$4+$5+$6+$7+$8+$9}' /proc/stat)
while true; do
  sleep 5
  cur=$(awk '/^cpu /{print $2+$3+$4+$7+$8+$9, $2+$3+$4+$5+$6+$7+$8+$9}' /proc/stat)
  busy=$(echo "$prev $cur" | awk '{db=$3-$1; dt=$4-$2; if (dt>0) printf "%.1f", 100*db/dt; else print 0}')
  mem=$(free -m | awk '/^Mem:/{print $3","$7}')
  n=$(docker ps -q | wc -l)
  echo "$(date +%s),$busy,$mem,$n" >> /tmp/samples.csv
  prev=$cur
done
