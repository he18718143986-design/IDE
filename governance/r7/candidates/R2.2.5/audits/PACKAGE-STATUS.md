# Candidate R2.2.5 - Package Status

**Candidate:** R2.2.5  
**Parent:** R2.2.4 (immutable archive)  
**Policy / Schema:** 1.1.0 / 2 / 2  
**Status:** DRAFT_UNSIGNED_UNADOPTED_NOT_FROZEN  
**Local verification:** PASS  
**Independent normative review:** PENDING  
**Trust root:** NOT_ESTABLISHED  
**Implementation authorization:** NONE

## Policy identity

- Canonical bytes: 128743
- Canonical SHA-256: `b9538c41d4fa741c07b7487f4a1943e76171d012ceb37c7a5ba2fc077bd06df8`
- Domain-separated Policy digest: `a73d3486fda4b0f7d31b8d864c3737757a0ecab303cf41c6e167ab27b8b62e1e`

## Local checks

817/817 unit tests, 192/192 negative cases, 28/28 Schema meta-validation, 381/381 local references, 64 DAG edges and 143/143 Crosswalk consumer-field assertions passed. Python and Node canonicalizers agree. The candidate ZIP was independently re-extracted and all package-manifest entries verified.

## Scope and limits

R2.2.5 corrects source provenance, source locks, candidate labels and digest-bound metadata for seven Crosswalk edges. No intended Registry/Fork Recovery semantic or DAG-topology changes. Local checks do not establish identity, account control, key custody, rights, Witness independence, external Registry or Anchor validity. The Policy is not frozen, adopted or signed; no implementation authorization exists.

## GitHub branch distribution

The complete original Candidate R2.2.5 ZIP is stored in this branch under `distribution/archive-parts/` as 14 ordered binary parts. Reconstruct it with `distribution/reassemble.sh`; the script verifies the original ZIP SHA-256 `16d478faf1f2bdcaccecf66e3e08d086ce9e27529d6cee0135ef70b2aeafa82a` and runs `unzip -t`. The manifest records the part order, byte sizes, and Git blob IDs. This archive contains the full candidate package and its preserved parent materials.
