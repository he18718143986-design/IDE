# R2.2.5 Publication Closeout

**Repository:** `he18718143986-design/IDE`  
**Branch:** `r7/candidate-r2.2.5-normative-traceability`  
**Candidate artifact synchronization commit:** `b0cb1082578b0c8c210a53e602d5541f0c896c06`  
**Direct parent commit:** `adcc45ec20253444be61c93415ffd4f04e09d054`  
**Remote verification date:** 2026-12-26

## 1. Git publication evidence

The GitHub branch ref was fetched and resolved to `b0cb1082578b0c8c210a53e602d5541f0c896c06`. The commit object confirms that its direct parent is `adcc45ec20253444be61c93415ffd4f04e09d054`. The commit contains 21 changed files, all within `governance/r7/candidates/R2.2.5/`. PR #804 and PR #805 remain unchanged by this publication closeout.

## 2. Candidate archive identity

- Archive: `Stagent_R7_Policy_v1.1.0_Candidate_R2.2.5.zip`
- Size: **10,746,746 bytes**
- SHA-256: `271f645fd3c40af13788554fb700fd121fe3fedcd2579b2c765d7f53098eaf8c`
- Internal package payload files: **164**
- Remote `ARCHIVE-PARTS.json` Git Blob SHA: `bb8ebc6c608d5820fdea2ef4ba4603c9ecad88c1`
- Remote ZIP sidecar Git Blob SHA: `75398260cf7d07563752839dde65f0d07473d312`
- Sidecar content exactly matches the manifest: **PASS**

The complete ZIP is represented in GitHub by fourteen ordered binary part blobs, not by one archive blob.

## 3. Remote part-by-part verification

The recursive Git tree for commit `b0cb1082578b0c8c210a53e602d5541f0c896c06` was fetched. Every remote part entry matches both its expected Git Blob SHA-1 and byte size in the remote `ARCHIVE-PARTS.json`.

| Part | Size (bytes) | Remote Git Blob SHA-1 |
|---:|---:|---|
| 01 | 767,625 | `f13fd0bea2bbe06dd3532ecdc811bcf6f7106531` |
| 02 | 767,625 | `5985c07652b9801d0d35399bb593a89bf1d4f04a` |
| 03 | 767,625 | `e3b71501bcd3468f5ac2bb3e5f3692060c61fd99` |
| 04 | 767,625 | `28fa0671bb15c2bfe71c20f8c00c5337792ba054` |
| 05 | 767,625 | `4d7ddab351ccb49cd9a43d1ec04cc30a151b6bd6` |
| 06 | 767,625 | `5fa9a871e128596710f0e47b5640dbb34c800a6f` |
| 07 | 767,625 | `58d3519d2a6346a245b29a89b3d5f25209fadedf` |
| 08 | 767,625 | `ac22fb5d3985cce63981b244a6d420e9010ff6b8` |
| 09 | 767,625 | `2a0441f2c49af19c9bd226e384b08eaab12c67b8` |
| 10 | 767,625 | `78531bfc579aba90b324a1fc8f5b23271dbc53e1` |
| 11 | 767,625 | `85d17cb591604c2c2ffc647c8ddd927d14770f6c` |
| 12 | 767,625 | `31def9a4043fe315c3f354fc63a1c92d73e8b0ef` |
| 13 | 767,625 | `4cd2eb69551bdeb81c6c8bfd8da33898a220d05b` |
| 14 | 767,621 | `6829bca47e429325ff316bbc91ec9bc0c28fb6f2` |

- Part entries: **14/14 PASS**
- Sum of remote part sizes: **10,746,746 bytes**
- Declared ZIP size: **10,746,746 bytes**
- Exact total-size match: **PASS**

Before push, the local reassembly script reconstructed the ZIP, verified the declared archive SHA-256, and verified **164/164** internal package checksums. This remote re-fetch confirms that GitHub serves exactly the 14 blob objects referenced by the published manifest. The resulting byte sequence is therefore bound to the same ZIP SHA-256 through the previously verified local reconstruction.

## 4. Policy and parent identities

Remote Policy Identity file Git Blob SHA: `34acd19f340ce25ba7b5e08d7f6f2705e39113fa`.

**R2.2.5**
- Canonical bytes: `129991`
- Canonical SHA-256: `9e505779f93804141b291bab?9e505779f93804141b291de43a70b4c8b7bb2b0bf808711a090d3fac5d0c41fb`
- Domain-separated Policy Digest: `7de7f1ee6731c199ed9b85b625e57f6f242414503abc771228ca219ddbb2e1c0`
- Status: `DRAFT_UNSIGNED_UNADOPTED_NOT_FROZEN`

**Authoritative R2.2.4 parent** (source-lock Git Blob `9bdff4b484e45895885985ab661eb177ef8d0f08`)
- ZIP SHA-256: `d02b70d75d0f280a5225b5f985e7e6ac40ba56e63e830ec7b694d57d35d6dda9`
- Parent Policy Digest: `e33b4700ddba1460da9fcc68082d772a1f5be71da40e24f9e0ede7e32cb2d892`
- Superseded alternate ZIP SHA-256: `1b026ea782476d243537fe5c27134e5c53b7b45bc458a158590f1af53257cdea`

These identities match the selected parent lineage and regenerated candidate Policy Identity.

## 5. Stacked branch ancestry and PR state

PR #805 head commit: `f4b11dbef807e1e9183f915842c17f1bed7596c1` on `r7/candidate-r2.2.3-independent`.  
Compare from that exact commit to the candidate sync commit `b0cb1082578b0c8c210a53e602d5541f0c896c06`:

- Ahead: **7 commits**
- Behind: **0 commits**
- Changed paths: **27**
- Changed paths outside `governance/r7/candidates/R2.2.5/`: **0**

The ancestry is structurally suitable for a stacked PR using `r7/candidate-r2.2.3-independent` as the base branch rather than `main`. This record does not create or authorize that PR.

- PR #804: **OPEN**, merged=false, head `a0dfb46419c17d3a5e8646c22896c7282ba7b87a`.
- PR #805: **OPEN**, merged=false, head `f4b11dbef807e1e9183f915842c17f1bed7596c1`, base `main`.

## 6. CI evidence and limits

- Combined commit status entries: **0**
- Push-triggered GitHub Actions workflow runs returned: **0**

No CI pass is claimed where GitHub returned no status or workflow run. The candidate package contains local validation logs; this closeout independently binds repository publication and remote distribution identity, not legal authority, human identity, key custody, live Registry operations, external Witnesses or Anchors.

## 7. Authorization boundary

This file is stored outside the candidate ZIP to avoid a self-referential archive/commit digest. It records the publication commit and independently fetched remote distribution evidence.

Policy v1.1.0 remains draft, unsigned, unadopted and not frozen. No Genesis Declaration was signed; no trust root or implementation authority was established. No PR was created, approved or merged, and no release was authorized.
