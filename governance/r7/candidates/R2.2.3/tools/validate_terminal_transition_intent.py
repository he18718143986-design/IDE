#!/usr/bin/env python3
"""Validate Schema-2 Terminal Transition Intent completeness and semantic bounds."""
from __future__ import annotations
import argparse
import json
import re
from pathlib import Path
from typing import Any, Iterable
from jsonschema import Draft202012Validator, FormatChecker, RefResolver

ROOT = Path(__file__).resolve().parents[1]
SCHEMA_DIR = ROOT / "schemas"
FORBIDDEN_ARTIFACT_TYPES = {
    "BPR_FINAL", "BP20_RESULT", "FINAL_ANCHOR_RECEIPT", "FINAL_ESTABLISHMENT_ANCHOR_RECEIPT",
    "STATE_RECOGNITION_EVENT", "FINAL_ANCHOR_PAYLOAD",
}
EXPECTED_PROHIBITED_REFS = [
    "BPR_FINAL", "BP20_RESULT", "FINAL_ANCHOR_RECEIPT", "STATE_RECOGNITION_EVENT"
]
PLACEHOLDER_PATTERNS = [
    re.compile(r"\[[^\]\r\n]{1,120}\]"),
    re.compile(r"<[^<>\r\n]{1,120}>"),
    re.compile(r"\{\{[^{}\r\n]{1,120}\}\}"),
    re.compile(r"\b(?:PENDING|TBD|TODO|PLACEHOLDER|REPLACE_ME|CHANGEME)\b", re.IGNORECASE),
]

class TerminalIntentError(ValueError):
    pass

def _strict_load(path: Path) -> Any:
    def pairs(items):
        out = {}
        for key, value in items:
            if key in out:
                raise TerminalIntentError(f"duplicate JSON key: {key}")
            out[key] = value
        return out
    return json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=pairs)

def _validator() -> Draft202012Validator:
    schema = _strict_load(SCHEMA_DIR / "terminal-transition-intent.schema.json")
    store = {}
    for path in SCHEMA_DIR.glob("*.json"):
        if path.name == "schema-version-matrix.json":
            continue
        obj = _strict_load(path)
        store[path.name] = obj
        if isinstance(obj, dict) and "$id" in obj:
            store[obj["$id"]] = obj
            store[obj["$id"] + "#"] = obj
    resolver = RefResolver(base_uri=(SCHEMA_DIR / "terminal-transition-intent.schema.json").as_uri(), referrer=schema, store=store)
    return Draft202012Validator(schema, resolver=resolver, format_checker=FormatChecker())

def _walk(value: Any, path: str = "$", skip_prohibited_declaration: bool = True) -> Iterable[tuple[str, Any]]:
    if isinstance(value, dict):
        for key, child in value.items():
            child_path = f"{path}.{key}"
            if skip_prohibited_declaration and key == "prohibited_refs":
                continue
            yield from _walk(child, child_path, skip_prohibited_declaration)
    elif isinstance(value, list):
        for index, child in enumerate(value):
            yield from _walk(child, f"{path}[{index}]", skip_prohibited_declaration)
    else:
        yield path, value

def validate_terminal_transition_intent(record: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(record, dict):
        raise TerminalIntentError("Terminal Intent must be a JSON object")
    errors = sorted(_validator().iter_errors(record), key=lambda e: list(e.absolute_path))
    if errors:
        first = errors[0]
        raise TerminalIntentError(f"Schema 2 rejection at {list(first.absolute_path)}: {first.message}")

    if record.get("contains_placeholders") is not False or type(record.get("contains_placeholders")) is not bool:
        raise TerminalIntentError("contains_placeholders must be the required boolean false")
    if record.get("prohibited_refs") != EXPECTED_PROHIBITED_REFS:
        raise TerminalIntentError("prohibited_refs must equal the exact forbidden-reference declaration")

    for path, value in _walk(record):
        if isinstance(value, str):
            for pattern in PLACEHOLDER_PATTERNS:
                match = pattern.search(value)
                if match:
                    raise TerminalIntentError(f"unresolved placeholder marker at {path}: {match.group(0)}")
        if isinstance(value, str) and value in FORBIDDEN_ARTIFACT_TYPES:
            raise TerminalIntentError(f"forbidden forward artifact reference at {path}: {value}")
        if isinstance(value, dict):
            artifact_type = value.get("artifact_type")
            if artifact_type in FORBIDDEN_ARTIFACT_TYPES:
                raise TerminalIntentError(f"forbidden forward artifact type at {path}: {artifact_type}")
    return {
        "result": "PASS",
        "record_type": "TERMINAL_TRANSITION_INTENT",
        "document_schema_version": "2",
        "placeholder_scan": "PASS",
        "prohibited_reference_scan": "PASS",
    }

def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("record", type=Path)
    args = parser.parse_args()
    try:
        result = validate_terminal_transition_intent(_strict_load(args.record))
    except Exception as exc:
        print(json.dumps({"result": "REJECTED", "reason": str(exc)}, indent=2))
        return 1
    print(json.dumps(result, indent=2))
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
