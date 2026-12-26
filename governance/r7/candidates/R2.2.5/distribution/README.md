# Candidate R2.2.5 distribution archive

The complete, original Candidate R2.2.5 ZIP is preserved as fourteen ordered binary parts in `archive-parts/`. The parts are byte ranges of the original ZIP, not a recompressed or modified package.

- Original ZIP size: **7,148,994 bytes**
- Original ZIP SHA-256: `16d478faf1f2bdcaccecf66e3e08d086ce9e27529d6cee0135ef70b2aeafa82a`
- The package's internal `PACKAGE-SHA256SUMS.txt` manifest was verified locally: 151/151 listed files matched.

From this directory run:

```sh
./reassemble.sh
```

The script concatenates the binary parts in order, verifies the original ZIP SHA-256, and runs `unzip -t`. The reconstructed ZIP contains the complete R2.2.5 candidate package, including Policy, canonical bytes, digest, Crosswalk, schemas, tools, tests, audit records, upstream source locks, and immutable preservation materials. The ZIP itself remains the authoritative byte-preserving package; no files inside it have been normalized during this ingestion.
