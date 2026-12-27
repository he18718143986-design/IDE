#!/usr/bin/env python3
"""Validate Schema-2 Policy Registry Fork Recovery records."""
from __future__ import annotations
import argparse
import json
from pathlib import Path
from typing import Any
from jsonschema import Draft202012Validator, FormatChecker, RefResolver

ROOT = Path(__file__).resolve().parents[1]
SCHEMA_DIR = ROOT / "schemas"

class ForkRecoveryError(ValueError):
    pass

def _strict_load(path: Path) -> Any:
    def pairs(items):
        out = {}
        for key, value in items:
            if key in out:
                raise ForkRecoveryError(f"duplicate JSON key: {key}")
            out[key] = value
        return out
    return json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=pairs)

def _validator() -> Draft202012Validator:
    schema = _strict_load(SCHEMA_DIR / "fork-recovery.schema.json")
    store = {}
    for path in SCHEMA_DIR.glob("*.json"):
        if path.name == "schema-version-matrix.json":
            continue
        obj = _strict_load(path)
        store[path.name] = obj
        if isinstance(obj, dict) and "$id" in obj:
            store[obj["$id"]] = obj
            store[obj["$id"] + "#"] = obj
    resolver = RefResolver(base_uri=(SCHEMA_DIR / "fork-recovery.schema.json").as_uri(), referrer=schema, store=store)
    return Draft202012Validator(schema, resolver=resolver, format_checker=FormatChecker())

def validate_fork_recovery(record: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(record, dict):
        raise ForkRecoveryError("Fork Recovery record must be a JSON object")
    errors = sorted(_validator().iter_errors(record), key=lambda e: list(e.absolute_path))
    if errors:
        first = errors[0]
        raise ForkRecoveryError(f"Schema 2 rejection at {list(first.absolute_path)}: {first.message}")
    tips = record["competing_tips"]
    digests = [tip["event_digest"] for tip in tips]
    refs = [tip["event_ref"]["artifact_id"] for tip in tips]
    if len(set(digests)) != len(digests):
        raise ForkRecoveryError("competing_tips must preserve distinct competing event digests")
    if len(set(refs)) != len(refs):
        raise ForkRecoveryError("competing_tips must preserve distinct event references")
    if record["no_silent_tip_selection"] is not True:
        raise ForkRecoveryError("no_silent_tip_selection must be true")
    if record["history_rewritten"] is not False:
        raise ForkRecoveryError("history_rewritten must be false")
    return {
        "result": "PASS",
        "record_type": "POLICY_REGISTRY_FORK_RECOVERY",
        "competing_tip_count": len(tips),
        "history_rewritten": False,
        "no_silent_tip_selection": True,
    }

def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("record", type=Path)
    args = parser.parse_args()
    try:
        result = validate_fork_recovery(_strict_load(args.record))
    except Exception as exc:
        print(json.dumps({"result": "REJECTED", "reason": str(exc)}, indent=2))
        return 1
    print(json.dumps(result, indent=2))
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
