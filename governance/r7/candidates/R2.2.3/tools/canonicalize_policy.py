#!/usr/bin/env python3
"""Strict constrained-profile JCS canonicalizer for the Candidate R2.2.3 Policy object."""
import hashlib
import json
import pathlib
import sys

def reject_pairs(pairs):
    out = {}
    for key, value in pairs:
        if key in out:
            raise ValueError(f"duplicate JSON key: {key}")
        out[key] = value
    return out

def reject_number(raw):
    raise ValueError(f"JSON numeric values are forbidden in the immutable policy: {raw}")

def walk(value, path="$"):
    if isinstance(value, dict):
        for key, child in value.items():
            if not key.isascii() or any(ord(c) < 0x20 or ord(c) > 0x7e for c in key):
                raise ValueError(f"non-ASCII/non-printable key at {path}")
            walk(child, path + "." + key)
    elif isinstance(value, list):
        for index, child in enumerate(value):
            walk(child, f"{path}[{index}]")
    elif isinstance(value, str):
        if not value.isascii() or any(ord(c) < 0x20 or ord(c) > 0x7e for c in value):
            raise ValueError(f"non-ASCII/non-printable string at {path}")
    elif value is None or isinstance(value, bool):
        return
    else:
        raise ValueError(f"unsupported policy JSON value {type(value).__name__} at {path}")

def main():
    source = pathlib.Path(sys.argv[1])
    canonical_path = pathlib.Path(sys.argv[2])
    domain = sys.argv[3].encode("ascii")
    raw = source.read_bytes()
    if raw.startswith(b"\xef\xbb\xbf"):
        raise ValueError("UTF-8 BOM is forbidden")
    text = raw.decode("utf-8", errors="strict")
    obj = json.loads(text, object_pairs_hook=reject_pairs, parse_int=reject_number, parse_float=reject_number)
    walk(obj)
    canonical = json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    existing = canonical_path.read_bytes()
    digest = hashlib.sha256(domain + b"\x00" + canonical).hexdigest()
    print(f"IMPLEMENTATION=Python {sys.version.split()[0]} json (strict pairs hook; numeric-free ASCII profile)")
    print(f"INPUT_BYTES={len(raw)}")
    print(f"CANONICAL_BYTES={len(canonical)}")
    print(f"CANONICAL_FILE_BYTES={len(existing)}")
    print(f"CANONICAL_BYTE_EXACT_MATCH={canonical == existing}")
    print(f"CANONICAL_FILE_SHA256={hashlib.sha256(existing).hexdigest()}")
    print(f"POLICY_DOMAIN={domain.decode('ascii')}")
    print(f"POLICY_DIGEST={digest}")
    if canonical != existing:
        raise SystemExit("canonical byte mismatch")
if __name__ == "__main__":
    main()
