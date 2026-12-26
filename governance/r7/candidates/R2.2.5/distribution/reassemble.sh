#!/bin/sh
set -eu
HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
ARCHIVE="$HERE/Stagent_R7_Policy_v1.1.0_Candidate_R2.2.5.zip"
PARTS="$HERE/archive-parts"
EXPECTED="40ae2ec3c7fa7e281b05d7c65b160c960d909abefe00cc2d3f72a4c6c9fa1812"
: > "$ARCHIVE"
COUNT=0
for PART in "$PARTS"/Stagent_R7_Policy_v1.1.0_Candidate_R2.2.5.zip.part-*; do
  [ -f "$PART" ] || { echo "Missing archive part: $PART" >&2; exit 1; }
  cat "$PART" >> "$ARCHIVE"
  COUNT=$((COUNT + 1))
done
[ "$COUNT" -eq 14 ] || { echo "Expected 14 parts, found $COUNT" >&2; exit 1; }
if command -v shasum >/dev/null 2>&1; then ACTUAL=$(shasum -a 256 "$ARCHIVE" | awk '{print $1}'); elif command -v sha256sum >/dev/null 2>&1; then ACTUAL=$(sha256sum "$ARCHIVE" | awk '{print $1}'); else echo "Need shasum or sha256sum." >&2; exit 1; fi
if [ "$ACTUAL" != "$EXPECTED" ]; then rm -f "$ARCHIVE"; echo "SHA-256 mismatch: $ACTUAL" >&2; exit 1; fi
unzip -t "$ARCHIVE"
echo "PASS: reconstructed Candidate R2.2.5 archive SHA-256 $ACTUAL"
