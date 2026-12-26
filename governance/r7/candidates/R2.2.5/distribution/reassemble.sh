#!/bin/sh
set -eu
HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
ARCHIVE="$HERE/Stagent_R7_Policy_v1.1.0_Candidate_R2.2.5.zip"
PARTS="$HERE/archive-parts"
EXPECTED="271f645fd3c40af13788554fb700fd121fe3fedcd2579b2c765d7f53098eaf8c"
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
python3 - "$ARCHIVE" <<'PY'
from zipfile import ZipFile
import hashlib,sys
with ZipFile(sys.argv[1]) as z:
    assert z.testzip() is None
    m=[n for n in z.namelist() if n.endswith('/PACKAGE-SHA256SUMS.txt')]
    assert len(m)==1
    prefix=m[0].rsplit('/',1)[0]+'/'
    rows=[line.split('  ',1) for line in z.read(m[0]).decode().splitlines() if line.strip()]
    assert len(rows)==164,(len(rows),164)
    for h,rel in rows: assert hashlib.sha256(z.read(prefix+rel)).hexdigest()==h,rel
print('PASS: candidate internal SHA-256 manifest 164/164')
PY
echo "PASS: reconstructed Candidate R2.2.5 archive SHA-256 $ACTUAL"
