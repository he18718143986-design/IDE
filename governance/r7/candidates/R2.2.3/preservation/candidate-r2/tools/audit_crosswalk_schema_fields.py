#!/usr/bin/env python3
"""Independently check Crosswalk consumer field paths against Candidate R2 schemas.

This is intentionally separate from the DAG validator and negative-mutation harness.
It follows local $ref links (including common.schema.json) and requires each
Crosswalk consumer_required_fields dotted path to exist in at least one schema
assigned to that consumer artifact label. Existence is not sufficient proof of
requiredness/type/semantic equivalence; those remain follow-up checks.
"""
from __future__ import annotations
import json
import hashlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CROSSWALK = ROOT / "crosswalk/DAG-to-Policy-Artifact-Contract-Crosswalk.json"
SCHEMA_DIR = ROOT / "schemas"
OUTPUT = ROOT / "audits/crosswalk-schema-contract-audit.json"
MARKDOWN = ROOT / "audits/Crosswalk-Schema-Contract-Independent-Audit.md"

CONSUMER_SCHEMAS = {
    "Canonical Project Governance Scope Manifest": ["project-scope-manifest.schema.json"],
    # There is no dedicated account-control-verification-attestation schema in the catalog.
    # Both available account-control record schemas are checked, and the artifact gap is reported.
    "GitHub Account-Control Verification Attestation": [
        "account-control-challenge.schema.json",
        "account-control-challenge-lifecycle-event.schema.json",
    ],
    "Signing-Credential-to-Identity Binding Attestation": ["signing-key-binding-attestation.schema.json"],
    "Pre-Signing Evidence Manifest": ["e0-pre-signing-evidence-manifest.schema.json"],
    "Founder Genesis Declaration": ["founder-genesis-declaration.schema.json"],
    "Detached Genesis Declaration Signature": ["detached-declaration-signature.schema.json"],
    "Independent Witness Attestation and Conflict Disclosure": [
        "witness-attestation.schema.json", "witness-conflict-disclosure.schema.json"
    ],
    "Post-Signing Evidence Manifest": ["e1-post-signing-evidence-manifest.schema.json"],
    "Initial Genesis Anchor Payload": ["initial-anchor-payload.schema.json"],
    "Initial Genesis Anchor Receipt Verification Event": ["anchor-receipt-verification.schema.json"],
    "Bootstrap Predicate Report for BP-01 through BP-19": ["bpr-pre20.schema.json"],
    "Terminal Transition Intent": ["terminal-transition-intent.schema.json"],
    "BP-20 Predicate Result": ["bp20-result.schema.json"],
    "Final Bootstrap Predicate Report for BP-01 through BP-20": ["bpr-final.schema.json"],
    "Final Establishment Anchor Payload": ["final-anchor-payload.schema.json"],
    "Final Establishment Anchor Receipt Verification Event": ["anchor-receipt-verification.schema.json"],
    "Terminal State Recognition Event": ["state-recognition.schema.json"],
}


def strict_load(path: Path):
    def hook(pairs):
        result = {}
        for key, value in pairs:
            if key in result:
                raise ValueError(f"duplicate JSON key {key!r} in {path}")
            result[key] = value
        return result
    return json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=hook)


def load_schemas():
    return {p.name: strict_load(p) for p in SCHEMA_DIR.glob("*.schema.json")}


def resolve_ref(schema, schemas):
    ref = schema.get("$ref") if isinstance(schema, dict) else None
    if not ref:
        return schema
    if "#" not in ref:
        return None
    filename, fragment = ref.split("#", 1)
    current = schemas.get(filename) if filename else schema
    if current is None:
        return None
    for part in fragment.strip("/").split("/") if fragment else []:
        part = part.replace("~1", "/").replace("~0", "~")
        if part == "$defs":
            current = current.get("$defs", {})
        else:
            current = current.get(part, {}) if isinstance(current, dict) else {}
    return current


def resolve_path(schema, dotted_path, schemas):
    current = schema
    traversed = []
    for segment in dotted_path.split("."):
        current = resolve_ref(current, schemas)
        if not isinstance(current, dict):
            return False, ".".join(traversed), f"unresolved schema reference before `{segment}`"
        properties = current.get("properties", {})
        if segment not in properties:
            schema_title = current.get("title", "unnamed schema object")
            return False, ".".join(traversed), f"missing property `{segment}` under {schema_title}"
        current = properties[segment]
        traversed.append(segment)
    return True, ".".join(traversed), "path exists"


def run():
    crosswalk = strict_load(CROSSWALK)
    schemas = load_schemas()
    checks = []
    unbound_consumers = []
    for edge in crosswalk["edges"]:
        consumer = edge["consumer_artifact"]
        candidate_files = CONSUMER_SCHEMAS.get(consumer)
        if not candidate_files:
            unbound_consumers.append({"edge_id": edge["edge_id"], "consumer_artifact": consumer})
            continue
        for field_path in edge["consumer_required_fields"]:
            outcomes = []
            for filename in candidate_files:
                schema = schemas.get(filename)
                if schema is None:
                    outcomes.append({"schema_file": filename, "exists": False, "reason": "schema file missing"})
                else:
                    exists, resolved_path, reason = resolve_path(schema, field_path, schemas)
                    outcomes.append({"schema_file": filename, "exists": exists, "resolved_path": resolved_path, "reason": reason})
            matched = any(item["exists"] for item in outcomes)
            checks.append({
                "edge_id": edge["edge_id"],
                "from": edge["from"],
                "to": edge["to"],
                "consumer_artifact": consumer,
                "field_path": field_path,
                "result": "PRESENT_IN_CONSUMER_SCHEMA" if matched else "MISSING_FROM_CONSUMER_SCHEMA",
                "schema_checks": outcomes,
            })
    missing = [x for x in checks if x["result"] == "MISSING_FROM_CONSUMER_SCHEMA"]
    present = [x for x in checks if x["result"] == "PRESENT_IN_CONSUMER_SCHEMA"]
    affected_edges = sorted({x["edge_id"] for x in missing})
    edge_summary = []
    by_edge = {}
    for item in checks:
        by_edge.setdefault(item["edge_id"], []).append(item)
    for edge in crosswalk["edges"]:
        items = by_edge.get(edge["edge_id"], [])
        missing_items = [item for item in items if item["result"] == "MISSING_FROM_CONSUMER_SCHEMA"]
        edge_summary.append({
            "edge_id": edge["edge_id"], "from": edge["from"], "to": edge["to"],
            "field_assertions": len(items), "present": len(items) - len(missing_items),
            "missing": len(missing_items), "missing_fields": [x["field_path"] for x in missing_items],
            "consumer_artifact": edge["consumer_artifact"],
        })
    schema_catalog = strict_load(ROOT / "policy/Policy-v1.1.0-Candidate-R2.1.json").get("record_schema_catalog", {})
    source_digests = {
        "crosswalk_file_sha256": hashlib.sha256(CROSSWALK.read_bytes()).hexdigest(),
        "policy_file_sha256": hashlib.sha256((ROOT / "policy/Policy-v1.1.0-Candidate-R2.1.json").read_bytes()).hexdigest(),
        "schema_catalog_file_sha256": hashlib.sha256((ROOT / "policy/Policy-v1.1.0-Candidate-R2.1.json").read_bytes()).hexdigest(),
        "schema_files_sha256": {
            name: hashlib.sha256((SCHEMA_DIR / name).read_bytes()).hexdigest()
            for name in schema_catalog.get("schemas", []) if (SCHEMA_DIR / name).exists()
        },
    }
    report = {
        "audit_id": "R7-R2-CROSSWALK-SCHEMA-FIELD-AUDIT",
        "candidate": "Policy v1.1.0 Candidate R2",
        "policy_digest": "5487aaec9403bd84c155f7ad9e0f7636b0c81f163755376569c6475f98f9cf66",
        "source_digests": source_digests,
        "crosswalk_edge_count": len(crosswalk["edges"]),
        "consumer_field_assertion_count": len(checks),
        "field_paths_present": len(present),
        "field_paths_missing": len(missing),
        "affected_edge_count": len(affected_edges),
        "affected_edge_ids": affected_edges,
        "unbound_consumer_artifacts": unbound_consumers,
        "edge_summary": edge_summary,
        "account_control_schema_gap": {
            "consumer_artifact": "GitHub Account-Control Verification Attestation",
            "dedicated_schema_present": False,
            "available_related_schemas": ["account-control-challenge.schema.json", "account-control-challenge-lifecycle-event.schema.json"],
            "finding": "Neither available schema represents the exact verification-attestation artifact named by the Crosswalk. A dedicated record contract or an explicit node/output mapping is required."
        },
        "method": "Exact dotted-path property existence check against consumer schemas, resolving local common.schema.json $ref definitions. This does not yet prove requiredness, type compatibility, semantic equality, or that an artifact reference digest is the right producer output.",
        "findings": missing,
        "result": "BLOCKED_ON_CROSSWALK_SCHEMA_FIELD_MISMATCH" if missing or unbound_consumers else "PASS",
        "recommendation": "Do not freeze/sign/adopt Candidate R2 until every consumer_required_fields path is reconciled with its assigned consumer schema, requiredness/types are checked, and missing artifact schemas are supplied or the Crosswalk's consumer contract is corrected."
    }
    OUTPUT.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    lines = [
        "# Candidate R2 — Independent Crosswalk / Schema Contract Audit",
        "",
        "**Disposition:** `BLOCKED_ON_CROSSWALK_SCHEMA_FIELD_MISMATCH`  ",
        "**Scope:** read-only local audit of Candidate R2 Crosswalk consumer field paths against the exact schema catalog.  ",
        "**Policy digest:** `5487aaec9403bd84c155f7ad9e0f7636b0c81f163755376569c6475f98f9cf66`",
        "",
        "## Executive finding",
        "",
        f"The Crosswalk contains **{len(crosswalk['edges'])} direct edge contracts** and **{len(checks)} declared consumer-field assertions**. The topology set remains 64/64 aligned to the Policy graph, but the field paths are not aligned to the assigned Consumer Schema contracts: **{len(present)} paths exist; {len(missing)} paths are absent**, affecting **{len(affected_edges)} of 64 edges**.",
        "",
        "This is a substantive R2 contract inconsistency. A graph edge can be present and acyclic while its claimed consumer input field does not exist in the formal record schema. Therefore the prior 157/157 synthetic negative-test pass and 164/164 local unittest pass do not establish Crosswalk-to-Schema conformance; those tests did not exercise every field-path assertion against the consumer schemas.",
        "",
        "## Scope and method",
        "",
        "- Loaded the machine-readable Crosswalk and all Candidate R2 schema files with duplicate-key rejection.",
        "- Mapped each named consumer artifact to its catalogued JSON Schema file(s).",
        "- Resolved local `$ref` pointers, including `common.schema.json#/$defs/artifact_ref` and `subject_ref`.",
        "- Checked each dotted `consumer_required_fields` path segment against the consumer schema's `properties` tree.",
        "- A path counted as present only if it resolved structurally in at least one schema mapped to that consumer artifact.",
        "- This check does **not yet** prove every present property is listed as required, has the intended type/format, has the correct producer semantics, or is adequately validated by positive/negative instance fixtures.",
        "",
        "## Results",
        "",
        "| Measure | Result |",
        "|---|---:|",
        f"| DAG direct edges | {len(crosswalk['edges'])}/64 |",
        f"| Consumer field assertions | {len(checks)} |",
        f"| Paths found in mapped schemas | {len(present)} |",
        f"| Paths missing from mapped schemas | {len(missing)} |",
        f"| Edges with at least one missing field path | {len(affected_edges)}/64 |",
        "",
        "## Per-edge results",
        "",
        "| Edge | Dependency | Field paths | Present | Missing | Missing paths |",
        "|---|---|---:|---:|---:|---|",
    ]
    for edge in edge_summary:
        missing_text = ", ".join(f'`{x}`' for x in edge['missing_fields']) or "—"
        lines.append(f"| {edge['edge_id']} | {edge['from']} → {edge['to']} | {edge['field_assertions']} | {edge['present']} | {edge['missing']} | {missing_text} |")
    lines += [
        "",
        "## Specific structural gap: ACCTV output contract",
        "",
        "The Crosswalk names the ACCTV consumer/producer artifact as `GitHub Account-Control Verification Attestation`, but the R2 schema catalog contains only `account-control-challenge.schema.json` and `account-control-challenge-lifecycle-event.schema.json`. Neither is a schema for the named verification-attestation output with the fields asserted by R7E-002/R7E-003. The package needs either a dedicated ACCTV verification result/attestation schema or a normative correction that precisely identifies which record is the DAG node output and which record is only the challenge input/lifecycle event.",
        "",
        "## Interpretation and required remediation",
        "",
        "1. Do not change the Policy digest or claim the current Crosswalk has passed contract conformance. The Policy canonical file remains unchanged by this audit.",
        "2. For each missing field, choose explicitly whether the Crosswalk path is wrong, the consumer schema is incomplete, or the artifact boundary was modelled incorrectly.",
        "3. Where a generic artifact reference is intended, use the actual `artifact_ref` contract (`artifact_type`, `artifact_id`, `schema_version`, `digest`) rather than inventing `policy_digest`, `policy_version`, `manifest_id` or `version` below the ref object. Keep producer-specific version fields at the consumer root where the schema requires them.",
        "4. Create or explicitly map the ACCTV verification output schema; do not substitute the challenge object for the verification attestation.",
        "5. After the normative resolution, update the Crosswalk and/or Schema 2 artifacts as a new candidate revision. Add automated tests asserting every Crosswalk field path exists, is required at the intended depth, has compatible type/format, and binds the exact producer output digest.",
        "6. Rerun all 157 negative cases and the full local suite, then recompute any affected artifact digests and package checksums. The policy digest only changes if the immutable Policy JSON itself changes.",
        "",
        "## What remains valid",
        "",
        "- The 19-node / 64-edge / 3-forbidden-edge topology and the PR #804 DAG v2 identity comparison remain separately verified.",
        "- The 157/157 local synthetic negative cases and 164/164 local unittest run remain accurate for the assertions they actually execute.",
        "- Python/Node constrained-profile canonicalization and the current Policy digest remain reproducible because this supplemental audit did not modify Policy JSON or canonical bytes.",
        "- None of these results proves live identity, GitHub account control, rights, witness independence, Registry deployment, external anchors or governance authority.",
        "",
        "## Evidence files",
        "",
        "- Machine-readable result: `audits/crosswalk-schema-contract-audit.json`.",
        "- Reproducer: `tools/audit_crosswalk_schema_fields.py`.",
        "- Source Crosswalk: `crosswalk/DAG-to-Policy-Artifact-Contract-Crosswalk.json`.",
        "- Schema catalog: `policy/Policy-v1.1.0-Candidate-R2.1.json` → `record_schema_catalog`.",
        "",
        "**Final result:** `BLOCKED_ON_CROSSWALK_SCHEMA_FIELD_MISMATCH`. Candidate R2 remains unsigned and unadopted; this audit makes no implementation or governance authorization.",
    ]
    MARKDOWN.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(json.dumps({k: report[k] for k in ["crosswalk_edge_count", "consumer_field_assertion_count", "field_paths_present", "field_paths_missing", "affected_edge_count", "affected_edge_ids", "result"]}, indent=2))
    return report


if __name__ == "__main__":
    run()
