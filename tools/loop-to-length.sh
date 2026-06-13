#!/usr/bin/env bash
# loop-to-length.sh — extend a captured master into a long video by looping it.
#
# Use this for 2–3 h uploads: capture a clean master with record.js, then loop
# it up to the target length here. This is far faster than a full real-time
# capture, at the cost of repetition — fine for focus/ambient content, where a
# 10–20 min loop is rarely noticed.
#
# Seam note: the loop point is a hard cut (no crossfade — reliably blending a
# clip into itself N times is fiddly and tends to soften the dither). To keep
# the seam invisible, capture a master whose length lands on a whole number of
# musical bars and whose motion has no hard "reset"; the city/earth scenes drift
# continuously, so a straight cut reads as just another moment passing.
#
# Usage:
#   ./loop-to-length.sh <master.mp4> <target-hours> [out.mp4]
#
# Example:
#   ./loop-to-length.sh ../out/02-pixel-city-15m.mp4 3
set -euo pipefail

SRC="${1:?usage: loop-to-length.sh <master.mp4> <target-hours> [out.mp4]}"
HOURS="${2:?need target length in hours, e.g. 3}"
OUT="${3:-}"

[ -f "$SRC" ] || { echo "✗ no such file: $SRC"; exit 1; }
command -v ffprobe >/dev/null || { echo "✗ ffprobe not found (install ffmpeg)"; exit 1; }

SRCDUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$SRC")
TARGET=$(awk -v h="$HOURS" 'BEGIN{print h*3600}')
LOOPS=$(awk -v t="$TARGET" -v s="$SRCDUR" 'BEGIN{n=int(t/s)+1; if(n<1)n=1; print n}')

if [ -z "$OUT" ]; then
  base="$(basename "${SRC%.*}")"
  OUT="$(dirname "$SRC")/${base%-*}-${HOURS}h.mp4"
fi

echo "▶ master : $SRC  (${SRCDUR}s)"
echo "  target : ${HOURS}h  →  ${LOOPS}× loop"
echo "  output : $OUT"

# -stream_loop N plays the input N+1 times; -t trims to the exact target length.
# Video is stream-copied (no re-encode, instant, lossless); audio is re-encoded
# only because trimming mid-stream needs it.
N=$((LOOPS - 1))
ffmpeg -y -stream_loop "$N" -i "$SRC" -t "$TARGET" \
  -c:v copy -c:a aac -b:a 320k -movflags +faststart \
  "$OUT"

DUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT")
MB=$(awk -v b="$(stat -c%s "$OUT")" 'BEGIN{printf "%.0f", b/1e6}')
echo "✓ done: $OUT  (${DUR}s, ${MB} MB)"
