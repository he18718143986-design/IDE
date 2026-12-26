#!/usr/bin/env python3
"""Deterministic Schema-2 success-only BPR aggregate validator for Candidate R2.2.3."""
from __future__ import annotations
import argparse
import json
from pathlib import Path
from typing import Any
from jsonschema import Draft202012Validator, FormatChecker, RefResolver

ROOT = Path(__file__).resolve().parents[1]
SCHEMA_DIR = ROOT / "schemas"
POLICY_PATH = ROOT / "policy/Policy-v1.1.0-Candidate-R2.2.3.json"

class BPRValidationError(ValueError):
    pass

def _strict_load(path: Path) -> Any:
    def pairs(items):
        result = {}
        for key, value in items:
            if key in result:
                raise BPRValidationError(f"duplicate JSON key: {key}")
            result[key] = value
        return result
    return json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=pairs)

def _schema_validator(schema_name: str) -> Draft202012Validator:
    schema = _strict_load(SCHEMA_DIR / schema_name)
    store = {}
    for path in SCHEMA_DIR.glob("*.json"):
        if path.name == "schema-version-matrix.json":
            continue
        obj = _strict_load(path)
        store[path.name] = obj
        if isinstance(obj, dict) and "$id" in obj:
            store[obj["$id"]] = obj
            store[obj["$id"] + "#"] = obj
    resolver = RefResolver(base_uri=(SCHEMA_DIR / schema_name).as_uri(), referrer=schema, store=store)
    return Draft202012Validator(schema, resolver=resolver, format_checker=FormatChecker())

def validate_bpr_aggregate(report: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(report, dict):
        raise BPRValidationError("BPR report must be a JSON object")
    record_type = report.get("record_type")
    if record_type == "BPR_PRE20":
        schema_name, expected_count = "bpr-pre20.schema.json", 19
    elif record_type == "BPR_FINAL":
        schema_name, expected_count = "bpr-final.schema.json", 20
    else:
        raise BPRValidationError("record_type must be BPR_PRE20 or BPR_FINAL")

    errors = sorted(_schema_validator(schema_name).iter_errors(report), key=lambda err: list(err.absolute_path))
    if errors:
        first = errors[0]
        raise BPRValidationError(f"{schema_name} schema rejection at {list(first.absolute_path)}: {first.message}")

    policy = _strict_load(POLICY_PATH)
    expected_names = set(policy["predicate_schema"]["predicates"][:expected_count])
    results = report.get("predicate_results")
    if not isinstance(results, dict) or set(results) != expected_names or len(results) != expected_count:
        raise BPRValidationError("predicate_results must contain exactly the required BP set for this report type")
    if report.get("aggregate_status") != "PASS":
        raise BPRValidationError("success-only BPR aggregate_status must be PASS")

    binding_fields = (
        "claim_id", "declaration_version", "policy_digest", "scope_manifest_digest", "e0_digest", "e1_digest"
    )
    try:
        root_binding = {field: report[field] for field in binding_fields}
    except KeyError as exc:
        raise BPRValidationError(f"BPR root binding missing field {exc.args[0]}") from exc

    for predicate_id, result in results.items():
        if result.get("status") != "PASS":
            raise BPRValidationError(f"{predicate_id} is not PASS in a success-only BPR")
        if result.get("claim_binding") != root_binding:
            raise BPRValidationError(f"{predicate_id}.claim_binding does not exactly match BPR root claim/digest tuple")

    return {
        "result": "PASS",
        "record_type": record_type,
        "predicate_count": expected_count,
        "aggregate_status": "PASS",
        "claim_binding_verified": True,
        "schema": schema_name,
    }

def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("record", type=Path, help="BPR_PRE20 or BPR_FINAL JSON record")
    args = parser.parse_args()
    try:
        report = _strict_load(args.record)
        result = validate_bpr_aggregate(report)
    except Exception as exc:
        print(json.dumps({"result": "REJECTED", "reason": str(exc)}, indent=2))
        return 1
    print(json.dumps(result, indent=2))
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
