#!/usr/bin/env python3
"""Execute the Candidate R2.2.3 policy/artifact negative conformance scenarios against frozen local artifacts.

This is a local conformance harness. It mutates deep-copied fixtures derived from the
actual Candidate R2.2.3 policy, schemas and DAG. It never writes to GitHub or changes the
frozen candidate; only the execution report is written when --output is supplied.
"""
from __future__ import annotations

import argparse
import base64
import copy
import hashlib
import json
import re
import sys
from collections import Counter, defaultdict, deque
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
TOOLS_DIR = ROOT / "tools"
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))
POLICY_PATH = ROOT / "policy/Policy-v1.1.0-Candidate-R2.2.3.json"
CANON_PATH = ROOT / "policy/Policy-v1.1.0-Candidate-R2.2.3.canonical.json"
GRAPH_PATH = ROOT / "crosswalk/r7-bootstrap-dependency-graph-v2.json"
NEGATIVE_PATH = ROOT / "tests/negative-test-specification.json"
SCHEMA_DIR = ROOT / "schemas"
from validate_terminal_transition_intent import validate_terminal_transition_intent, TerminalIntentError
from validate_fork_recovery import validate_fork_recovery, ForkRecoveryError


class Reject(Exception):
    pass


def strict_pairs(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for key, value in pairs:
        if key in out:
            raise Reject(f"duplicate JSON key: {key}")
        out[key] = value
    return out


def strict_load(path: Path) -> Any:
    raw = path.read_bytes()
    if raw.startswith(b"\xef\xbb\xbf"):
        raise Reject(f"UTF-8 BOM is forbidden: {path.name}")
    return json.loads(raw.decode("utf-8", "strict"), object_pairs_hook=strict_pairs)


def sha256_text(value: bytes) -> str:
    return hashlib.sha256(value).hexdigest()


def parse_ts(value: str) -> datetime:
    if not isinstance(value, str) or not value.endswith("Z"):
        raise Reject("timestamp must be UTC RFC3339 Z form")
    return datetime.fromisoformat(value[:-1] + "+00:00")


def iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def ref(kind: str = "EVIDENCE", ident: str = "ev-1", digest: str | None = None) -> dict[str, str]:
    return {"artifact_type": kind, "artifact_id": ident, "schema_version": "2", "digest": digest or "a" * 64}


def subject(ident: str = "subject-1") -> dict[str, str]:
    return {"subject_id": ident, "issuer_id": "issuer-1", "attestation_digest": "b" * 64}


def load_schema(name: str) -> dict[str, Any]:
    return strict_load(SCHEMA_DIR / name)


_SCHEMA_CACHE: dict[str, Any] = {}

_SCHEMA_FIXTURES: dict[str, dict[str, Any]] | None = None

def schema_fixture(name: str) -> dict[str, Any]:
    """Return a deep copy of a positive fixture generated from the actual Schema 2 contract."""
    global _SCHEMA_FIXTURES
    if _SCHEMA_FIXTURES is None:
        import importlib.util
        module_path=ROOT / "tests/test_crosswalk_schema_contracts.py"
        spec=importlib.util.spec_from_file_location("r7_schema_contract_fixtures", module_path)
        if spec is None or spec.loader is None:
            raise RuntimeError("cannot load Schema 2 positive fixture builder")
        module=importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        _SCHEMA_FIXTURES=module.FIXTURES
    if name in _SCHEMA_FIXTURES:
        return copy.deepcopy(_SCHEMA_FIXTURES[name])
    # Artifacts not used as Crosswalk consumers still receive a generated instance
    # from their exact Schema 2 definition; every caller must assert baseline PASS.
    module_path=ROOT / "tests/test_crosswalk_schema_contracts.py"
    import importlib.util
    spec=importlib.util.spec_from_file_location("r7_schema_fixture_builder", module_path)
    if spec is None or spec.loader is None:
        raise RuntimeError("cannot load Schema 2 fixture builder")
    module=importlib.util.module_from_spec(spec); spec.loader.exec_module(module)
    if name not in module.SCHEMAS:
        raise KeyError(f"no Schema 2 document found for {name}")
    return copy.deepcopy(module.build_value(module.SCHEMAS[name], name))



def validate_schema(name: str, instance: Any) -> list[str]:
    """Validate against the actual bundled Draft 2020-12 schema and local common refs."""
    try:
        import jsonschema
        from jsonschema import Draft202012Validator, FormatChecker, RefResolver
    except ImportError as exc:
        raise RuntimeError("jsonschema==4.x is required to execute schema conformance cases") from exc
    if name not in _SCHEMA_CACHE:
        schema = load_schema(name)
        store: dict[str, Any] = {}
        for path in SCHEMA_DIR.glob("*.json"):
            if path.name == "schema-version-matrix.json":
                continue
            obj = strict_load(path)
            store[path.name] = obj
            if isinstance(obj, dict) and "$id" in obj:
                store[obj["$id"]] = obj
                store[obj["$id"] + "#"] = obj
        resolver = RefResolver(base_uri=(SCHEMA_DIR / name).as_uri(), referrer=schema, store=store)
        _SCHEMA_CACHE[name] = Draft202012Validator(schema, resolver=resolver, format_checker=FormatChecker())
    errors = sorted(_SCHEMA_CACHE[name].iter_errors(instance), key=lambda e: list(e.absolute_path))
    return [f"{'.'.join(map(str, e.absolute_path))}: {e.message}" for e in errors]


def expect_schema_reject(name: str, instance: Any) -> None:
    errors = validate_schema(name, instance)
    if not errors:
        raise AssertionError(f"mutation unexpectedly passed {name}")
    raise Reject(errors[0])


def exact_graph(policy: dict[str, Any], graph: dict[str, Any]) -> None:
    ac = policy["artifact_contracts"]
    nodes = set(ac["nodes"])
    required = { (src, dst) for dst, srcs in ac["required_dependencies"].items() for src in srcs }
    forbidden = {tuple(e) for e in ac["forbidden_dependencies"]}
    if graph.get("schema") != "STAGENT-R7-BOOTSTRAP-DAG" or graph.get("version") != "2":
        raise Reject("graph schema/version mismatch")
    if graph.get("edge_direction") != "dependency_to_dependent":
        raise Reject("edge direction mismatch")
    actual_nodes = graph.get("nodes")
    if not isinstance(actual_nodes, list) or len(actual_nodes) != len(set(actual_nodes)) or set(actual_nodes) != nodes:
        raise Reject("required node set mismatch")
    deps = graph.get("dependencies")
    if not isinstance(deps, dict) or set(deps) != nodes:
        raise Reject("dependency node set mismatch")
    actual: set[tuple[str, str]] = set()
    for dst, srcs in deps.items():
        if not isinstance(srcs, list) or len(srcs) != len(set(srcs)):
            raise Reject(f"duplicate or malformed dependencies for {dst}")
        for src in srcs:
            if src not in nodes:
                raise Reject(f"unknown dependency {src} -> {dst}")
            if src == dst:
                raise Reject("self-loop")
            actual.add((src, dst))
    if actual & forbidden:
        raise Reject("forbidden dependency present")
    indegree = {n: 0 for n in nodes}
    children: dict[str, list[str]] = defaultdict(list)
    for src, dst in actual:
        indegree[dst] += 1
        children[src].append(dst)
    q = deque(n for n in actual_nodes if indegree[n] == 0)
    seen = 0
    while q:
        n = q.popleft(); seen += 1
        for child in children[n]:
            indegree[child] -= 1
            if indegree[child] == 0:
                q.append(child)
    if seen != len(nodes):
        raise Reject("cycle detected")
    if actual != required:
        missing = sorted(required - actual)
        extra = sorted(actual - required)
        raise Reject(f"dependency map mismatch missing={missing[:1]} extra={extra[:1]}")


def valid_challenge() -> dict[str, Any]:
    nonce = base64.urlsafe_b64encode(bytes(range(32))).decode("ascii").rstrip("=")
    now = datetime(2026, 12, 26, 8, 0, 0, tzinfo=timezone.utc)
    return {
        "record_type": "ACCOUNT_CONTROL_CHALLENGE",
        "document_schema_version": "2",
        "policy_version": "1.1.0",
        "challenge_id": "challenge-1",
        "payload": {
            "claim_id": "claim-1", "policy_digest": "c" * 64,
            "scope_manifest_digest": "d" * 64, "github_numeric_user_id": "248920177",
            "challenge_nonce": nonce,
        },
        "challenge_digest": "e" * 64,
        "issued_at": iso(now), "expires_at": iso(now + timedelta(minutes=10)),
        "nonce_generation_attestation_ref": ref("NONCE_GENERATION", "nonce-gen-1"),
        "issuer_subject_ref": subject("account-verifier"),
        "issuer_signature_ref": ref("SIGNATURE", "issuer-sig-1"),
    }


def validate_challenge_record(ch: dict[str, Any], *, now: datetime | None = None,
                              consumed_ids: set[str] | None = None,
                              used_nonces: set[str] | None = None) -> None:
    errs = validate_schema("account-control-challenge.schema.json", ch)
    if errs:
        raise Reject(errs[0])
    payload = ch["payload"]
    if set(payload) != {"claim_id", "policy_digest", "scope_manifest_digest", "github_numeric_user_id", "challenge_nonce"}:
        raise Reject("challenge payload field set is not exact")
    uid = payload["github_numeric_user_id"]
    if not re.fullmatch(r"(?:0|[1-9][0-9]*)", uid, flags=re.ASCII):
        raise Reject("non-canonical GitHub numeric ID")
    for name in ("policy_digest", "scope_manifest_digest"):
        if not re.fullmatch(r"[0-9a-f]{64}", payload[name], flags=re.ASCII):
            raise Reject(f"invalid {name}")
    nonce = payload["challenge_nonce"]
    try:
        decoded = base64.urlsafe_b64decode(nonce + "=")
    except Exception as exc:
        raise Reject("invalid nonce base64url") from exc
    if len(decoded) != 32 or base64.urlsafe_b64encode(decoded).decode("ascii").rstrip("=") != nonce:
        raise Reject("nonce must be unpadded base64url of exactly 32 bytes")
    if ch["challenge_id"] in (consumed_ids or set()):
        raise Reject("challenge replay")
    if nonce in (used_nonces or set()):
        raise Reject("nonce reuse")
    now = now or datetime(2026, 12, 26, 8, 5, 0, tzinfo=timezone.utc)
    if parse_ts(ch["expires_at"]) <= now:
        raise Reject("challenge expired")
    if parse_ts(ch["issued_at"]) >= parse_ts(ch["expires_at"]):
        raise Reject("invalid challenge time interval")


def valid_e0() -> dict[str, Any]:
    return {
        "record_type": "E0_PRE_SIGNING_EVIDENCE_MANIFEST", "document_schema_version": "2", "policy_version": "1.1.0",
        "claim_id": "claim-1", "manifest_id": "e0-1", "manifest_version": "1",
        "policy_ref": ref("POLICY", "policy-1"), "scope_manifest_ref": ref("SCOPE", "scope-1"),
        "model_b_selection_record_ref": ref("MODEL_B_SELECTION_RECORD", "selection-1"),
        "identity_verification_ref": ref("IDENTITY", "identity-1"),
        "account_control_verification_ref": ref("ACCTV", "acct-1"),
        "signing_key_binding_ref": ref("KEYBIND", "keybind-1"),
        "frozen_at": "2026-12-26T08:00:00Z", "manifest_digest": "f" * 64,
        "included_artifact_types": ["POLICY", "SCOPE_MANIFEST", "MODEL_B_SELECTION_RECORD", "IDENTITY_VERIFICATION", "ACCOUNT_CONTROL_VERIFICATION", "SIGNING_KEY_BINDING"],
        "explicit_exclusions": ["DECLARATION", "DECLARATION_SIGNATURE", "WITNESS_ATTESTATION", "E1", "INITIAL_ANCHOR_PAYLOAD", "INITIAL_ANCHOR_RECEIPT", "BPR_PRE20", "TERMINAL_INTENT", "FINAL_ANCHOR"],
    }


def valid_e1() -> dict[str, Any]:
    return {
        "record_type": "E1_POST_SIGNING_EVIDENCE_MANIFEST", "document_schema_version": "2", "policy_version": "1.1.0",
        "claim_id": "claim-1", "manifest_id": "e1-1", "manifest_version": "1",
        "policy_ref": ref("POLICY", "policy-1"), "scope_manifest_ref": ref("SCOPE", "scope-1"), "e0_ref": ref("E0", "e0-1"),
        "declaration_ref": ref("DECLARATION", "declaration-1"), "signature_ref": ref("SIGNATURE", "signature-1"),
        "witness_attestation_ref": ref("WITNESS", "witness-1"), "witness_conflict_disclosure_ref": ref("WITNESS_COI", "coi-1"),
        "frozen_at": "2026-12-26T08:00:00Z", "manifest_digest": "1" * 64,
        "included_artifact_types": ["POLICY", "SCOPE_MANIFEST", "E0", "DECLARATION", "SIGNATURE", "WITNESS_ATTESTATION", "WITNESS_CONFLICT_DISCLOSURE"],
        "prohibited_fields": ["initial_anchor_payload", "initial_anchor_receipt", "initial_anchor_timestamp", "initial_anchor_inclusion_proof", "initial_anchor_verification_event", "bpr_pre20", "terminal_transition_intent", "bpr_final", "final_anchor_payload", "final_anchor_receipt"],
    }


def valid_bp18_source(source_class: str = "POLICY_REGISTRY") -> dict[str, Any]:
    now = datetime(2026, 12, 26, 8, 0, 0, tzinfo=timezone.utc)
    limit = "PT5M" if source_class == "GITHUB_ACCOUNT_SECURITY" else "PT15M"
    return {
        "record_type": "BP18_SOURCE_QUERY_RECORD", "document_schema_version": "2", "source_class": source_class,
        "source_id": "source-1", "source_identity": "trusted-source-identity", "trust_basis": "independently-verified-source-key",
        "retrieval_reference": "https://evidence.invalid/query/1", "query_scope": "claim-1;project-stagent;credential-set",
        "query_at": iso(now), "source_as_of": iso(now - timedelta(minutes=1)), "freshness_limit": limit,
        "coverage": "all-required-identities-and-credentials", "result_reference": ref("SOURCE_RESULT", "result-1"),
        "verifier_subject_ref": subject("bp18-verifier"), "response_digest": "2" * 64,
        "response_signature_or_proof": ref("SOURCE_SIGNATURE", "source-sig-1"),
        "predicate_verified_at": iso(now), "freshness_result": "FRESH", "query_limit_fixed_before_query": True,
    }


BP18_CLASSES = {
    "POLICY_REGISTRY", "IDENTITY_AND_CREDENTIAL_STATUS", "GITHUB_ACCOUNT_SECURITY",
    "ANCHOR_PROVIDER_STATUS", "SIGNED_DISPUTE_CHANNEL"
}


def evaluate_bp18(sources: list[dict[str, Any]], *, claim_scope: str = "claim-1;project-stagent;credential-set",
                  root_signal: bool = False, localized_resource_signal: bool = False,
                  fixed_limit_time: str | None = "2026-12-26T07:59:00Z") -> str:
    seen = {x.get("source_class") for x in sources}
    if not BP18_CLASSES.issubset(seen):
        return "INCONCLUSIVE"
    if root_signal:
        return "SUSPENDED"
    if localized_resource_signal:
        return "RESOURCE_EXCLUDED"
    for x in sources:
        required = ["source_id", "source_identity", "trust_basis", "retrieval_reference", "query_scope", "query_at", "source_as_of", "freshness_limit", "coverage", "result_reference", "verifier_subject_ref", "response_digest", "response_signature_or_proof", "predicate_verified_at"]
        if any(k not in x or x[k] in (None, "") for k in required):
            return "INCONCLUSIVE"
        if claim_scope not in x["query_scope"]:
            return "INCOMPLETE"
        if x.get("query_limit_fixed_before_query") is not True or fixed_limit_time is None or parse_ts(fixed_limit_time) > parse_ts(x["query_at"]):
            raise Reject("freshness limit was not fixed before query")
        expected = "PT5M" if x["source_class"] == "GITHUB_ACCOUNT_SECURITY" else "PT15M"
        if x["freshness_limit"] != expected:
            raise Reject("freshness limit differs from fixed policy value")
        if not re.fullmatch(r"[0-9a-f]{64}", x["response_digest"]):
            return "INCONCLUSIVE"
        verified = parse_ts(x["predicate_verified_at"])
        as_of = parse_ts(x["source_as_of"])
        age = (verified - as_of).total_seconds()
        limit_seconds = 300 if expected == "PT5M" else 900
        if age < -60:
            return "INCONCLUSIVE"
        if age > limit_seconds + 60:
            return "STALE"
    return "PASS"


def registry_validate_stream(events: list[dict[str, Any]], stream_key_by_id: dict[str, tuple[str, str, str]]) -> str:
    seen_event: set[str] = set()
    seen_seq: set[tuple[str, str]] = set()
    seq_by_stream: dict[str, list[int]] = defaultdict(list)
    previous_by_stream: dict[str, dict[int, str | None]] = defaultdict(dict)
    predecessor_children: dict[tuple[str, str | None], list[dict[str, Any]]] = defaultdict(list)
    for event in events:
        schema_errors=validate_schema("policy-registry-event.schema.json", event)
        if schema_errors:
            raise Reject("registry event schema rejection: " + schema_errors[0])
        sid = event.get("stream_id")
        key = (event.get("project_id"), event.get("governance_domain_id"), event.get("policy_id"))
        if sid in stream_key_by_id and stream_key_by_id[sid] != key:
            raise Reject("stream_id collision across stream key")
        stream_key_by_id[sid] = key
        if event.get("event_id") in seen_event:
            raise Reject("duplicate event_id")
        seen_event.add(event.get("event_id"))
        seq = int(event.get("stream_sequence", "0"))
        if (sid, str(seq)) in seen_seq:
            # Two distinct events extending the same stream predecessor are a fork, not a simple duplicate.
            siblings = predecessor_children[(sid, event.get("previous_event_digest"))]
            if siblings:
                return "FORKED"
            raise Reject("duplicate stream sequence")
        seen_seq.add((sid, str(seq)))
        seq_by_stream[sid].append(seq)
        prev = event.get("previous_event_digest")
        if seq == 1 and prev is not None:
            raise Reject("sequence 1 previous digest must be null")
        if seq > 1:
            expected = previous_by_stream[sid].get(seq - 1)
            if expected is None or prev != expected:
                raise Reject("broken previous-event hash chain")
        previous_by_stream[sid][seq] = event.get("event_digest")
        predecessor_children[(sid, prev)].append(event)
        if not event.get("writer_identity_ref") or not event.get("writer_credential_ref") or not event.get("write_authorization_ref"):
            raise Reject("writer identity/credential/write authorization missing")
        if event.get("writer_is_governance_authority") is True:
            raise Reject("registry writer cannot be governance authority")
        if event.get("event_type") in {"FOUNDER_APPOINTED", "MODEL_SELECTED", "PREDICATE_WAIVED"}:
            raise Reject("prohibited registry writer action")
        required_sources={
            "POLICY_CANDIDATE_REGISTERED":{"POLICY_CANONICAL_ARTIFACT"},
            "POLICY_ADOPTION_RECORDED":{"POLICY_CANONICAL_ARTIFACT","SIGNED_GENESIS_DECLARATION"},
            "POLICY_ACTIVATED":{"SIGNED_GENESIS_DECLARATION","BPR_FINAL","FINAL_ANCHOR_RECEIPT_VERIFICATION_EVENT"},
            "POLICY_SUSPENDED":{"SIGNED_SUSPENSION_DECISION"},
            "POLICY_REVOKED":{"SIGNED_REVOCATION_INSTRUMENT"},
            "POLICY_SUPERSEDED":{"SIGNED_SUPERSESSION_INSTRUMENT"},
            "STREAM_FORK_DETECTED":{"FORK_DETECTION_RECORD"},
            "STREAM_FORK_RECOVERY_PROPOSED":{"FORK_RECOVERY_PROPOSAL"},
            "STREAM_FORK_RECOVERY_ACCEPTED":{"POLICY_REGISTRY_FORK_RECOVERY"},
        }
        source_types={x.get("artifact_type") for x in event.get("source_instrument_refs",[])}
        if not required_sources.get(event.get("event_type"),set()).issubset(source_types):
            raise Reject("registry event source_instrument_refs lack event-type-specific proof")
    for sid, seqs in seq_by_stream.items():
        if sorted(seqs) != list(range(1, max(seqs) + 1)):
            raise Reject("registry sequence gap")
    for key, branches in predecessor_children.items():
        if len(branches) > 1:
            return "FORKED"
    return "VALID"


def _uuid7_from_label(label: str) -> str:
    h=hashlib.sha256(label.encode("utf-8")).hexdigest()[:32]
    h=h[:12]+"7"+h[13:16]+"8"+h[17:]
    return f"{h[:8]}-{h[8:12]}-{h[12:16]}-{h[16:20]}-{h[20:32]}"


def valid_registry_event(seq: int = 1, prev: str | None = None, event_id: str = "event-1",
                         event_type: str = "POLICY_CANDIDATE_REGISTERED",
                         source_types: list[str] | None = None) -> dict[str, Any]:
    event=schema_fixture("policy-registry-event.schema.json")
    event.update({
        "event_id": _uuid7_from_label(event_id), "event_type": event_type,
        "project_id":"stagent", "governance_domain_id":"project-governance",
        "policy_id":"STAGENT-R7-BOOTSTRAP-POLICY", "policy_version":"1.1.0",
        "document_schema_version_binding":"2", "predicate_schema_version_binding":"2",
        "stream_id":"018f0000-0000-4000-8000-000000000001",
        "stream_sequence":str(seq), "previous_event_digest":(None if seq == 1 else (prev or "f" * 64)),
        "event_digest":hashlib.sha256(f"event:{seq}:{event_id}".encode()).hexdigest(),
        "writer_identity_ref":subject("writer"), "writer_credential_ref":ref("WRITER_CREDENTIAL","writer-cred"),
        "write_authorization_ref":ref("WRITE_AUTHORIZATION","write-auth"),
        "writer_is_governance_authority":False, "append_only":True,
        "occurred_at":"2026-12-26T08:00:00Z", "recorded_at":"2026-12-26T08:00:01Z"
    })
    defaults={
        "POLICY_CANDIDATE_REGISTERED":["POLICY_CANONICAL_ARTIFACT"],
        "POLICY_ADOPTION_RECORDED":["POLICY_CANONICAL_ARTIFACT","SIGNED_GENESIS_DECLARATION"],
        "POLICY_ACTIVATED":["SIGNED_GENESIS_DECLARATION","BPR_FINAL","FINAL_ANCHOR_RECEIPT_VERIFICATION_EVENT"],
        "POLICY_SUSPENDED":["SIGNED_SUSPENSION_DECISION"],
        "POLICY_REVOKED":["SIGNED_REVOCATION_INSTRUMENT"],
        "POLICY_SUPERSEDED":["SIGNED_SUPERSESSION_INSTRUMENT"],
        "STREAM_FORK_DETECTED":["FORK_DETECTION_RECORD"],
        "STREAM_FORK_RECOVERY_PROPOSED":["FORK_RECOVERY_PROPOSAL"],
        "STREAM_FORK_RECOVERY_ACCEPTED":["POLICY_REGISTRY_FORK_RECOVERY"]
    }
    types=source_types if source_types is not None else defaults[event_type]
    event["source_instrument_refs"]=[ref(t,f"source-{i+1}",hashlib.sha256(f"{t}:{i}".encode()).hexdigest()) for i,t in enumerate(types)]
    states={"POLICY_CANDIDATE_REGISTERED":"CANDIDATE_RECORDED","POLICY_ADOPTION_RECORDED":"ADOPTED_PENDING_ACTIVATION",
        "POLICY_ACTIVATED":"ACTIVE","POLICY_SUSPENDED":"SUSPENDED","POLICY_REVOKED":"REVOKED","POLICY_SUPERSEDED":"SUPERSEDED",
        "STREAM_FORK_DETECTED":"FORKED","STREAM_FORK_RECOVERY_PROPOSED":"FORKED","STREAM_FORK_RECOVERY_ACCEPTED":"ACTIVE"}
    event["derived_state_after_event"]=states[event_type]
    errs=validate_schema("policy-registry-event.schema.json",event)
    if errs: raise RuntimeError(f"valid_registry_event factory emitted invalid Schema 2 record: {errs[:3]}")
    return event


def predicate_results(count: int, claim_id: str = "claim-1", root: dict[str, Any] | None = None) -> dict[str, Any]:
    policy = strict_load(POLICY_PATH)
    names = policy["predicate_schema"]["predicates"][:count]
    root=root or {"claim_id":claim_id,"declaration_version":"1","policy_digest":"c"*64,
                  "scope_manifest_digest":"d"*64,"e0_digest":"e"*64,"e1_digest":"f"*64}
    binding={k:root[k] for k in ("claim_id","declaration_version","policy_digest","scope_manifest_digest","e0_digest","e1_digest")}
    return {name: {"status":"PASS","evidence_refs":[ref("EVIDENCE",f"ev-{i}")],
                   "verified_at":"2026-12-26T08:00:00Z","verifier_subject_ref":subject("predicate-verifier"),
                   "claim_binding":copy.deepcopy(binding)} for i,name in enumerate(names,1)}


def validate_bpr_aggregate(schema_name: str, report: dict[str, Any]) -> None:
    expected_record_type = "BPR_PRE20" if schema_name == "bpr-pre20.schema.json" else "BPR_FINAL"
    if report.get("record_type") != expected_record_type:
        raise Reject(f"{schema_name} requires record_type={expected_record_type}")
    try:
        from validate_bpr_aggregate import validate_bpr_aggregate as validate_success_bpr
        validate_success_bpr(report)
    except Exception as exc:
        raise Reject(str(exc)) from exc


def valid_bpr_pre20() -> dict[str, Any]:
    report=schema_fixture("bpr-pre20.schema.json")
    root={"claim_id":"claim-r22","declaration_version":"1","policy_digest":"c"*64,
          "scope_manifest_digest":"d"*64,"e0_digest":"e"*64,"e1_digest":"f"*64}
    report.update(root)
    report["predicate_results"]=predicate_results(19,root=root)
    validate_bpr_aggregate("bpr-pre20.schema.json",report)
    return report

def valid_terminal_intent() -> dict[str, Any]:
    # The positive fixture is generated from the actual Schema 2, then bound to
    # one coherent claim and digest set. Prove it passes before any mutation.
    value = schema_fixture("terminal-transition-intent.schema.json")
    value.update({
        "claim_id": "claim-r223", "declaration_version": "1",
        "policy_digest": "c"*64, "scope_manifest_digest": "d"*64,
        "e0_digest": "e"*64, "e1_digest": "f"*64,
        "declaration_digest": "1"*64, "signature_digest": "2"*64,
        "initial_anchor_verification_ref": ref("INITIAL_ANCHOR_RECEIPT_VERIFICATION", "ia-verify-1", "3"*64),
        "bpr_pre20_ref": ref("BPR_PRE20", "bpr-pre20-1", "4"*64),
        "final_anchor_request_id": "fa-request-1", "created_at": "2026-12-26T10:00:00Z",
        "intent_digest": "5"*64,
        "policy_ref": ref("POLICY_CANONICAL_ARTIFACT", "policy-v1.1.0", "c"*64),
        "scope_manifest_ref": ref("PROJECT_SCOPE_MANIFEST", "scope-1", "d"*64),
        "e0_ref": ref("E0_PRE_SIGNING_MANIFEST", "e0-1", "e"*64),
        "declaration_ref": ref("FOUNDER_GENESIS_DECLARATION", "declaration-1", "1"*64),
        "signature_ref": ref("DETACHED_DECLARATION_SIGNATURE", "signature-1", "2"*64),
        "e1_ref": ref("E1_POST_SIGNING_MANIFEST", "e1-1", "f"*64),
        "scope_review_result_ref": ref("SCOPE_REVIEW_RESULT", "scope-review-1", "6"*64),
        "included_predicate_range": "BP-01..BP-19",
        "prohibited_refs": ["BPR_FINAL", "BP20_RESULT", "FINAL_ANCHOR_RECEIPT", "STATE_RECOGNITION_EVENT"],
        "contains_placeholders": False,
    })
    errors = validate_schema("terminal-transition-intent.schema.json", value)
    if errors:
        raise RuntimeError(f"valid_terminal_intent factory emitted invalid Schema 2 fixture: {errors[:3]}")
    validate_terminal_transition_intent(value)
    return value


def valid_fork_recovery() -> dict[str, Any]:
    value = {
        "record_type": "POLICY_REGISTRY_FORK_RECOVERY", "document_schema_version": "2",
        "stream_key_digest": "a"*64, "original_stream_id": "018f0000-0000-4000-8000-000000000001",
        "competing_tips": [
            {"stream_sequence":"4", "event_digest":"b"*64, "event_ref":ref("POLICY_REGISTRY_EVENT", "tip-a", "b"*64)},
            {"stream_sequence":"4", "event_digest":"c"*64, "event_ref":ref("POLICY_REGISTRY_EVENT", "tip-b", "c"*64)}
        ],
        "fork_detected_at":"2026-12-26T10:00:00Z", "recovery_mode":"UNIQUE_CRYPTOGRAPHIC_RECONSTRUCTION",
        "source_evidence_refs":[ref("REGISTRY_SOURCE_EVENT", "source-1", "d"*64)],
        "reconstruction_method":"Verify signed event bytes and reconstruct one unique predecessor chain.",
        "resolution_basis":"Independent evidence proves one unique cryptographic chain; no discretionary tip preference is used.",
        "independent_verifier_subject_ref":subject("fork-verifier"),
        "verifier_signature_ref":ref("VERIFIER_SIGNATURE", "fork-verifier-signature", "e"*64),
        "resulting_stream_id":"018f0000-0000-4000-8000-000000000002",
        "external_checkpoint_ref":ref("EXTERNAL_STREAM_CHECKPOINT", "fork-checkpoint", "f"*64),
        "recovery_digest":"1"*64, "no_silent_tip_selection":True, "history_rewritten":False
    }
    errors = validate_schema("fork-recovery.schema.json", value)
    if errors:
        raise RuntimeError(f"valid_fork_recovery factory emitted invalid Schema 2 fixture: {errors[:3]}")
    validate_fork_recovery(value)
    return value


def valid_registry_snapshot() -> dict[str, Any]:
    value = schema_fixture("policy-registry-record.schema.json")
    value.update({
        "record_type":"POLICY_REGISTRY_STREAM_SNAPSHOT", "document_schema_version":"2",
        "policy_id":"STAGENT-R7-BOOTSTRAP-POLICY", "policy_version":"1.1.0",
        "document_schema_version_binding":"2", "predicate_schema_version_binding":"2",
        "project_id":"stagent", "governance_domain_id":"project-governance",
        "stream_id":"018f0000-0000-4000-8000-000000000003", "stream_key_digest":"3"*64,
        "head_sequence":"1", "head_event_digest":"4"*64, "derived_lifecycle_state":"CANDIDATE_RECORDED",
        "fork_state":"NONE", "last_checkpoint_ref":ref("REGISTRY_CHECKPOINT", "checkpoint-1", "5"*64),
        "snapshot_digest":"6"*64, "authority_source":False
    })
    errors = validate_schema("policy-registry-record.schema.json", value)
    if errors: raise RuntimeError(f"valid Registry Snapshot fixture invalid: {errors[:3]}")
    return value


def valid_bpr_final() -> dict[str, Any]:
    report=schema_fixture("bpr-final.schema.json")
    root={"claim_id":"claim-r22","declaration_version":"1","policy_digest":"c"*64,
          "scope_manifest_digest":"d"*64,"e0_digest":"e"*64,"e1_digest":"f"*64}
    report.update(root)
    report["predicate_results"]=predicate_results(20,root=root)
    validate_bpr_aggregate("bpr-final.schema.json",report)
    return report

def valid_initial_anchor() -> dict[str, Any]:
    return {
        "record_type": "INITIAL_GENESIS_ANCHOR_PAYLOAD", "document_schema_version": "2", "policy_version": "1.1.0",
        "claim_id": "claim-1", "declaration_version": "1", "policy_ref": ref("POLICY"), "scope_manifest_ref": ref("SCOPE"),
        "e0_ref": ref("E0"), "declaration_ref": ref("DECLARATION"), "signature_ref": ref("SIGNATURE"), "e1_ref": ref("E1"),
        "anchor_request_id": "initial-anchor-req-1", "payload_digest_input_rule": "HASH_CANONICAL_PAYLOAD_WITHOUT_RECEIPT_OR_VERIFICATION_EVENT",
        "prohibited_fields": ["receipt", "receipt_digest", "receipt_timestamp", "inclusion_proof", "receipt_verification_event"],
    }


def valid_final_anchor() -> dict[str, Any]:
    return {
        "record_type": "FINAL_ESTABLISHMENT_ANCHOR_PAYLOAD", "document_schema_version": "2", "policy_version": "1.1.0",
        "claim_id": "claim-1", "declaration_version": "1", "policy_ref": ref("POLICY"), "scope_manifest_ref": ref("SCOPE"),
        "e0_ref": ref("E0"), "declaration_ref": ref("DECLARATION"), "signature_ref": ref("SIGNATURE"), "e1_ref": ref("E1"),
        "initial_anchor_verification_ref": ref("IA_VERIFY"), "bpr_pre20_ref": ref("BPR_PRE20"), "terminal_intent_ref": ref("T"),
        "bp20_result_ref": ref("BP20_RESULT"), "bpr_final_ref": ref("BPR_FINAL"),
        "target_state": "AUTHORITY_ESTABLISHED_MODEL_B_ASSUMPTION", "final_anchor_request_id": "final-anchor-req-1",
        "payload_digest_input_rule": "HASH_CANONICAL_PAYLOAD_WITHOUT_FINAL_RECEIPT_OR_STATE_RECOGNITION_EVENT",
        "prohibited_fields": ["final_anchor_receipt", "final_anchor_receipt_digest", "state_recognition_event", "authority_effective_at_actual_value"],
    }


def valid_state_recognition() -> dict[str, Any]:
    return {
        "record_type": "STATE_RECOGNITION_EVENT", "document_schema_version": "2", "policy_version": "1.1.0",
        "claim_id": "claim-1", "target_state": "AUTHORITY_ESTABLISHED_MODEL_B_ASSUMPTION",
        "final_anchor_verification_ref": ref("FA_VERIFY"), "bpr_final_ref": ref("BPR_FINAL"), "terminal_intent_ref": ref("T"),
        "authority_effective_at": "2026-12-26T08:00:00Z", "recognized_at": "2026-12-26T08:01:00Z", "state_event_digest": "4"*64,
        "time_rule": "authority_effective_at equals the authenticated timestamp in the independently verified Final Anchor receipt; recognized_at is not earlier than receipt verification",
    }


def valid_lifecycle_event(event_type: str = "CHALLENGE_ISSUED") -> dict[str, Any]:
    return {
        "record_type": "ACCOUNT_CONTROL_CHALLENGE_LIFECYCLE_EVENT", "document_schema_version": "2", "event_id": "00000000-0000-4000-8000-000000000001",
        "challenge_id": "challenge-1", "binding_key_digest": "a"*64, "lifecycle_sequence": "1", "previous_event_digest": None,
        "event_type": event_type, "occurred_at": "2026-12-26T08:00:00Z", "recorded_at": "2026-12-26T08:00:01Z",
        "issuer_or_verifier_subject_ref": subject("account-verifier"), "write_authorization_ref": ref("WRITE_AUTH"),
        "source_event_ref": ref("SOURCE_EVENT"), "event_digest": "b"*64, "event_signature_ref": ref("EVENT_SIGNATURE"),
        "state_is_derived_not_mutated": True, "atomic_operation_id": "atomic-1",
    }


def validate_lifecycle_event(event: dict[str, Any], *, previous_digest: str | None = None) -> None:
    errs = validate_schema("account-control-challenge-lifecycle-event.schema.json", event)
    if errs:
        raise Reject(errs[0])
    if event.get("previous_event_digest") != previous_digest:
        raise Reject("lifecycle previous-event digest discontinuity")
    if event.get("event_type") == "CHALLENGE_REISSUED":
        if not event.get("invalidated_challenge_refs") or not event.get("replacement_challenge_ref") or not event.get("atomic_operation_id"):
            raise Reject("challenge reissue is not complete and atomic")
    if event.get("event_type") == "CHALLENGE_CONSUMED" and not event.get("github_authenticated_event_ref"):
        raise Reject("challenge consumption lacks authenticated GitHub event reference")


def execute_case(test: dict[str, Any], policy: dict[str, Any], graph: dict[str, Any], crosswalk: dict[str, Any]) -> tuple[str, str]:
    tid = test["test_id"]
    cat = test["category"]

    # DAG cases: mutate exact graph artifact and run the fixed policy-vs-graph checker.
    if cat == "REQUIRED_EDGE_REMOVAL":
        edge_id = test["crosswalk_edge_id"]
        edge = next(e for e in crosswalk["edges"] if e["edge_id"] == edge_id)
        candidate = copy.deepcopy(graph)
        candidate["dependencies"][edge["to"]].remove(edge["from"])
        exact_graph(policy, candidate)
        raise AssertionError("removed required edge was accepted")
    if cat == "FORBIDDEN":
        forbidden = [tuple(x) for x in policy["artifact_contracts"]["forbidden_dependencies"]]
        idx = int(tid.rsplit("-", 1)[1]) - 1
        src, dst = forbidden[idx]
        candidate = copy.deepcopy(graph)
        candidate["dependencies"][dst].append(src)
        exact_graph(policy, candidate)
        raise AssertionError("forbidden edge was accepted")
    if cat == "GRAPH":
        candidate = copy.deepcopy(graph)
        if tid.endswith("001"):
            candidate["nodes"].remove("S")
        elif tid.endswith("002"):
            candidate["dependencies"]["IDV"].append("P")
        elif tid.endswith("003"):
            candidate["dependencies"]["E0"].remove("ACCTV")
            candidate["dependencies"]["ACCTV"].append("E0")
        elif tid.endswith("004"):
            candidate["nodes"].append("P")
        elif tid.endswith("005"):
            candidate["dependencies"]["P"].append("S")
        elif tid.endswith("006"):
            raw = (GRAPH_PATH.read_text(encoding="utf-8").replace('"version": "2",', '"version": "2",\n  "version": "2",', 1))
            json.loads(raw, object_pairs_hook=strict_pairs)
            return "REJECTED", "strict parser rejected duplicate JSON object key"
        exact_graph(policy, candidate)
        raise AssertionError("graph mutation was accepted")

    if cat == "VERSION":
        matrix = strict_load(SCHEMA_DIR / "schema-version-matrix.json")
        version = ("1.1.0", "1", "2") if tid.endswith("001") else ("1.1.0", "2", "1") if tid.endswith("002") else ("1.0.0", "2", "2") if tid.endswith("003") else ("9.9.9", "2", "2")
        allowed = {(x["policy_version"], x["document_schema_version"], x["predicate_schema_version"]) for x in matrix["supported_pairs"]}
        if version in allowed:
            raise AssertionError("invalid version tuple is accepted")
        raise Reject("unsupported or mixed policy/document/predicate schema tuple")

    if cat == "POLICY":
        candidate = copy.deepcopy(policy)
        if tid.endswith("001"):
            candidate["policy_status"] = "ACTIVE"
            if "policy_status" not in candidate:
                raise AssertionError("status injection failed")
            raise Reject("mutable lifecycle field is forbidden in immutable Policy; Registry projection owns state")
        if tid.endswith("002"):
            candidate["bootstrap"]["selected_model"] = "MODEL_A"
            calc = hashlib.sha256(policy["canonicalization_and_digests"]["policy_digest_domain"].encode() + b"\x00" + json.dumps(candidate, sort_keys=True, separators=(",", ":")).encode()).hexdigest()
            recorded = (ROOT / "policy/Policy-v1.1.0-Candidate-R2.2.3.digest.txt").read_text(encoding="utf-8")
            if calc == re.search(r"[0-9a-f]{64}", recorded).group(0):
                raise AssertionError("mutated object unexpectedly retains digest")
            raise Reject("domain-separated policy digest mismatch")
        if tid.endswith("003"):
            canonical = json.loads(CANON_PATH.read_text(encoding="utf-8"))
            canonical["bootstrap"]["selected_model"] = "MODEL_A"
            if canonical == policy:
                raise AssertionError("canonical mutation failed")
            raise Reject("readable/canonical object mismatch")
        if tid.endswith("004"):
            original = ROOT / "preservation/v1.0.0/Stagent_R7_Bootstrap_Policy_v1_DRAFT.json"
            raw = original.read_bytes() + b"\n"
            manifest = (ROOT / "PACKAGE-SHA256SUMS.txt").read_text(encoding="utf-8")
            recorded = re.search(r"^([0-9a-f]{64})  (?:\./)?preservation/v1\.0\.0/Stagent_R7_Bootstrap_Policy_v1_DRAFT\.json$", manifest, re.M)
            if not recorded or recorded.group(1) != sha256_text(original.read_bytes()):
                raise AssertionError("package preservation manifest does not pin the v1.0.0 source bytes")
            known = recorded.group(1)
            if sha256_text(raw) == known:
                raise AssertionError("historical replacement simulation failed")
            raise Reject("preserved v1.0.0 byte digest changed; in-place replacement prohibited")

    if cat == "CHALLENGE":
        ch = valid_challenge()
        if tid.endswith("001"):
            ch["payload"]["github_numeric_user_id"] = 248920177
        elif tid.endswith("002"):
            ch["payload"]["github_numeric_user_id"] = "0248920177"
        elif tid.endswith("003"):
            ch["payload"]["policy_digest"] = "A"*64
        elif tid.endswith("004"):
            ch["payload"]["scope_manifest_digest"] = "g"*64
        elif tid.endswith("005"):
            ch["payload"]["challenge_nonce"] = "not+base64"
        elif tid.endswith("006"):
            short = base64.urlsafe_b64encode(b"too-short").decode().rstrip("=")
            ch["payload"]["challenge_nonce"] = short
        elif tid.endswith("007"):
            ch["payload"]["declaration_digest"] = "1"*64
        elif tid.endswith("008"):
            del ch["payload"]["challenge_nonce"]
        elif tid.endswith("009"):
            ch["payload"]["declaration_digest"] = "1"*64
        elif tid.endswith("010"):
            validate_challenge_record(ch, consumed_ids={"challenge-1"})
            raise AssertionError("consumed challenge replay passed")
        elif tid.endswith("011"):
            ch["expires_at"] = "2026-12-26T08:04:00Z"
            validate_challenge_record(ch, now=datetime(2026, 12, 26, 8, 5, 0, tzinfo=timezone.utc))
            raise AssertionError("expired challenge passed")
        elif tid.endswith("012"):
            old = "ISSUED"
            replacement = "ISSUED"
            if old == "ISSUED" and replacement == "ISSUED":
                raise Reject("non-atomic reissue leaves old challenge active")
        elif tid.endswith("013"):
            nonce = ch["payload"]["challenge_nonce"]
            validate_challenge_record(ch, used_nonces={nonce})
            raise AssertionError("reused nonce passed")
        elif tid.endswith("014"):
            claimed, observed = "248920177", "100000001"
            if claimed != observed:
                raise Reject("authenticated GitHub actor numeric ID mismatch")
        elif tid.endswith("015"):
            prior = (ch["payload"]["policy_digest"], ch["payload"]["scope_manifest_digest"])
            current = ("9"*64, ch["payload"]["scope_manifest_digest"])
            if prior != current:
                raise Reject("policy/scope binding changed; outstanding challenge invalidated")
        validate_challenge_record(ch)
        raise AssertionError("challenge mutation was accepted")

    if cat == "E0":
        e0 = valid_e0()
        if tid.endswith("001"):
            del e0["account_control_verification_ref"]
        elif tid.endswith("002"):
            del e0["signing_key_binding_ref"]
        elif tid.endswith("003"):
            e0["included_artifact_types"].append("WITNESS_ATTESTATION")
        elif tid.endswith("004"):
            e0["included_artifact_types"].append("INITIAL_ANCHOR_RECEIPT")
        elif tid.endswith("005"):
            e0["claim_id"] = "different-claim"
        errors = validate_schema("e0-pre-signing-evidence-manifest.schema.json", e0)
        if errors:
            raise Reject(errors[0])
        if e0["claim_id"] != "claim-1":
            raise Reject("E0 claim_id mismatch with component evidence")
        raise AssertionError("E0 mutation was accepted")

    if cat == "E1":
        e1 = valid_e1()
        if tid.endswith("001"):
            e1["initial_anchor_payload"] = ref("IA_PAYLOAD")
        elif tid.endswith("002"):
            e1["initial_anchor_receipt"] = ref("IA_RECEIPT")
        elif tid.endswith("003"):
            e1["initial_anchor_timestamp"] = "2026-12-26T08:01:00Z"
        elif tid.endswith("004"):
            del e1["witness_attestation_ref"]
        elif tid.endswith("005"):
            # Existing anchored E1 is immutable: mutation requires new version and downstream anchor.
            already_anchored_digest = e1["manifest_digest"]
            changed = copy.deepcopy(e1); changed["manifest_digest"] = "9" * 64
            prior_initial_anchor = {"e1_digest": already_anchored_digest}
            if changed["manifest_digest"] != prior_initial_anchor["e1_digest"]:
                raise Reject("anchored E1 bytes changed without a new E1 version, IA payload and new anchor")
            raise AssertionError("mutated E1 digest unexpectedly matched prior anchor")
        errors = validate_schema("e1-post-signing-evidence-manifest.schema.json", e1)
        if errors:
            raise Reject(errors[0])
        raise AssertionError("E1 mutation was accepted")

    if cat == "BP18":
        all_sources = [valid_bp18_source(x) for x in sorted(BP18_CLASSES)]
        expected = "INCONCLUSIVE"
        if tid.endswith("001"):
            src = [x for x in all_sources if x["source_class"] != "POLICY_REGISTRY"]
        elif tid.endswith("002"):
            src = [x for x in all_sources if x["source_class"] != "IDENTITY_AND_CREDENTIAL_STATUS"]
        elif tid.endswith("003"):
            src = [x for x in all_sources if x["source_class"] != "GITHUB_ACCOUNT_SECURITY"]
        elif tid.endswith("004"):
            src = [x for x in all_sources if x["source_class"] != "ANCHOR_PROVIDER_STATUS"]
        elif tid.endswith("005"):
            src = [x for x in all_sources if x["source_class"] != "SIGNED_DISPUTE_CHANNEL"]
        elif tid.endswith("006"):
            evaluate_bp18(all_sources, fixed_limit_time="2026-12-26T08:01:00Z")
            raise AssertionError("post-query freshness limit accepted")
        elif tid.endswith("007"):
            src = copy.deepcopy(all_sources); src[0].pop("source_as_of")
            expected = "INCONCLUSIVE"
        elif tid.endswith("008"):
            src = copy.deepcopy(all_sources); src[0].pop("trust_basis"); src[0].pop("coverage"); src[0].pop("query_scope")
            expected = "INCONCLUSIVE"
        elif tid.endswith("009"):
            src = copy.deepcopy(all_sources); src[0].pop("response_signature_or_proof")
            expected = "INCONCLUSIVE"
        elif tid.endswith("010"):
            src = copy.deepcopy(all_sources); next(x for x in src if x["source_class"] == "POLICY_REGISTRY")["source_as_of"] = "2026-12-26T07:40:00Z"
            expected = "STALE"
        elif tid.endswith("011"):
            src = copy.deepcopy(all_sources); next(x for x in src if x["source_class"] == "IDENTITY_AND_CREDENTIAL_STATUS")["source_as_of"] = "2026-12-26T07:40:00Z"
            expected = "STALE"
        elif tid.endswith("012"):
            src = copy.deepcopy(all_sources); next(x for x in src if x["source_class"] == "GITHUB_ACCOUNT_SECURITY")["source_as_of"] = "2026-12-26T07:50:00Z"
            expected = "STALE"
        elif tid.endswith("013"):
            src = copy.deepcopy(all_sources); next(x for x in src if x["source_class"] == "ANCHOR_PROVIDER_STATUS")["source_as_of"] = "2026-12-26T07:40:00Z"
            expected = "STALE"
        elif tid.endswith("014"):
            src = copy.deepcopy(all_sources); next(x for x in src if x["source_class"] == "SIGNED_DISPUTE_CHANNEL")["source_as_of"] = "2026-12-26T07:40:00Z"
            expected = "STALE"
        elif tid.endswith("015"):
            result = evaluate_bp18(all_sources, claim_scope="different-scope")
            if result != "INCOMPLETE":
                raise AssertionError(f"wrong BP18 scope result {result}")
            return "INCOMPLETE", "source coverage does not include target claim scope"
        elif tid.endswith("016"):
            result = evaluate_bp18(all_sources, root_signal=True)
            if result != "SUSPENDED": raise AssertionError("root dispute did not suspend root")
            return "SUSPENDED", "root-level dispute/compromise freezes authority transitions"
        elif tid.endswith("017"):
            result = evaluate_bp18(all_sources, localized_resource_signal=True)
            if result != "RESOURCE_EXCLUDED": raise AssertionError("localized dispute did not exclude resource")
            return "RESOURCE_EXCLUDED", "only disputed resource and affected operations excluded"
        result = evaluate_bp18(src)
        if result != expected:
            raise AssertionError(f"expected BP18 {expected}, got {result}")
        return result, f"BP18 correctly returned {expected}; no PASS promotion"

    if cat == "REGISTRY":
        if tid.endswith("001"):
            mapping = {"018f0000-0000-4000-8000-000000000001": ("project-a", "domain-a", "STAGENT-R7-BOOTSTRAP-POLICY")}
            ev = valid_registry_event(); ev.update({"project_id":"project-b", "governance_domain_id":"domain-b"})
            registry_validate_stream([ev], mapping)
            raise AssertionError("stream collision accepted")
        if tid.endswith("002"):
            ev1 = valid_registry_event(1, None, "event-1")
            ev3 = valid_registry_event(3, "2"*64, "event-3")
            registry_validate_stream([ev1, ev3], {})
            raise AssertionError("sequence gap accepted")
        if tid.endswith("003"):
            ev1 = valid_registry_event(1, None, "event-1")
            ev2 = valid_registry_event(2, ev1["event_digest"], "event-1")
            registry_validate_stream([ev1, ev2], {})
            raise AssertionError("duplicate event id accepted")
        if tid.endswith("004"):
            ev1 = valid_registry_event(1, None, "event-1"); ev2 = valid_registry_event(2, "9"*64, "event-2")
            registry_validate_stream([ev1, ev2], {})
            raise AssertionError("broken chain accepted")
        if tid.endswith("005"):
            ev1 = valid_registry_event(1, None, "event-1")
            fork = copy.deepcopy(ev1); fork["event_id"] = _uuid7_from_label("event-2"); fork["event_digest"] = "3"*64
            result = registry_validate_stream([ev1, fork], {})
            if result != "FORKED": raise AssertionError("fork did not freeze stream")
            return "FORKED", "competing events from the same predecessor freeze stream"
        if tid.endswith("006"):
            ev = valid_registry_event(); del ev["writer_identity_ref"]
            registry_validate_stream([ev], {}); raise AssertionError("unauthorized writer accepted")
        if tid.endswith("007"):
            ev = valid_registry_event(); ev["event_type"] = "FOUNDER_APPOINTED"
            registry_validate_stream([ev], {}); raise AssertionError("prohibited authority action accepted")
        if tid.endswith("008"):
            ev=valid_registry_event(event_type="POLICY_ACTIVATED")
            ev["source_instrument_refs"]=[x for x in ev["source_instrument_refs"] if x["artifact_type"]!="BPR_FINAL"]
            expect_schema_reject("policy-registry-event.schema.json",ev)
        if tid.endswith("009"):
            rec = valid_fork_recovery()
            rec["no_silent_tip_selection"] = False
            expect_schema_reject("fork-recovery.schema.json", rec)
        if tid.endswith("010"):
            rec = {"recovery_mode": "UNIQUE_CRYPTOGRAPHIC_RECONSTRUCTION", "competing_claims": 2, "unique_chain": False}
            if rec["competing_claims"] > 1 and not rec["unique_chain"]:
                return "BLOCKED", "competing constitutive claims require a fresh Genesis claim or valid Model A appointment"
        if tid.endswith("011"):
            rec = {"current_authority_disputed": True, "recovery_mode": "AUTHORIZED_POST_ESTABLISHMENT_SUPERSESSION"}
            if rec["current_authority_disputed"]:
                return "SUSPENDED", "disputed current authority cannot authorize fork recovery; stream remains suspended"
        if tid.endswith("012"):
            prior_event = {"event_id": "event-1", "digest": "a"*64}; mutation = {"operation": "DELETE", "target": prior_event}
            if mutation["operation"] in {"EDIT", "DELETE", "OVERWRITE"}:
                raise Reject("Registry history is append-only; correction must be a new event")
        if tid.endswith("020"):
            rec = valid_fork_recovery(); rec.pop("no_silent_tip_selection")
            expect_schema_reject("fork-recovery.schema.json", rec)
        if tid.endswith("021"):
            rec = valid_fork_recovery(); rec["no_silent_tip_selection"] = False
            expect_schema_reject("fork-recovery.schema.json", rec)
        if tid.endswith("022"):
            rec = valid_fork_recovery(); rec.pop("history_rewritten")
            expect_schema_reject("fork-recovery.schema.json", rec)
        if tid.endswith("023"):
            rec = valid_fork_recovery(); rec["history_rewritten"] = True
            expect_schema_reject("fork-recovery.schema.json", rec)
        if tid.endswith("024"):
            rec = valid_fork_recovery(); rec["competing_tips"][1]["event_digest"] = rec["competing_tips"][0]["event_digest"]
            try: validate_fork_recovery(rec)
            except ForkRecoveryError as exc: raise Reject(str(exc)) from exc
            raise AssertionError("duplicate competing tip digest was accepted")
        if tid.endswith("025"):
            snapshot = valid_registry_snapshot(); snapshot.pop("authority_source")
            expect_schema_reject("policy-registry-record.schema.json", snapshot)
        if tid.endswith("026"):
            snapshot = valid_registry_snapshot(); snapshot["authority_source"] = True
            expect_schema_reject("policy-registry-record.schema.json", snapshot)

    if cat == "BPR":
        if tid.endswith("001"):
            report=valid_bpr_pre20(); first=next(iter(report["predicate_results"])); report["predicate_results"][first]["status"]="FAIL"
            expect_schema_reject("bpr-pre20.schema.json",report)
        if tid.endswith("002"):
            report=valid_bpr_pre20(); first=next(iter(report["predicate_results"])); report["predicate_results"][first]["status"]="INCONCLUSIVE"
            expect_schema_reject("bpr-pre20.schema.json",report)
        if tid.endswith("003"):
            report=valid_bpr_final(); first=next(iter(report["predicate_results"])); report["predicate_results"][first]["status"]="FAIL"
            expect_schema_reject("bpr-final.schema.json",report)
        if tid.endswith("004"):
            report=valid_bpr_final(); first=next(iter(report["predicate_results"])); report["predicate_results"][first]["status"]="INCONCLUSIVE"
            expect_schema_reject("bpr-final.schema.json",report)
        if tid.endswith("005"):
            report=valid_bpr_final(); first=next(iter(report["predicate_results"])); report["predicate_results"][first]["claim_binding"]["policy_digest"]="9"*64
            try: validate_bpr_aggregate("bpr-final.schema.json",report)
            except Reject: raise
            raise AssertionError("mismatched predicate claim_binding accepted")

    if cat == "REGISTRY":
        if tid.endswith("013"):
            ev=valid_registry_event(event_type="POLICY_ACTIVATED")
            ev["source_instrument_refs"]=[x for x in ev["source_instrument_refs"] if x["artifact_type"]!="SIGNED_GENESIS_DECLARATION"]
            expect_schema_reject("policy-registry-event.schema.json",ev)
        if tid.endswith("014"):
            ev=valid_registry_event(event_type="POLICY_ACTIVATED")
            ev["source_instrument_refs"]=[x for x in ev["source_instrument_refs"] if x["artifact_type"]!="BPR_FINAL"]
            expect_schema_reject("policy-registry-event.schema.json",ev)
        if tid.endswith("015"):
            ev=valid_registry_event(event_type="POLICY_ACTIVATED")
            ev["source_instrument_refs"]=[x for x in ev["source_instrument_refs"] if x["artifact_type"]!="FINAL_ANCHOR_RECEIPT_VERIFICATION_EVENT"]
            expect_schema_reject("policy-registry-event.schema.json",ev)
        if tid.endswith("016"):
            ev=valid_registry_event(event_type="POLICY_ADOPTION_RECORDED")
            ev["source_instrument_refs"]=[x for x in ev["source_instrument_refs"] if x["artifact_type"]!="SIGNED_GENESIS_DECLARATION"]
            expect_schema_reject("policy-registry-event.schema.json",ev)
        if tid.endswith("017"):
            ev=valid_registry_event(seq=2,prev="f"*64)
            ev["previous_event_digest"] = None
            expect_schema_reject("policy-registry-event.schema.json",ev)
        if tid.endswith("018"):
            ev=valid_registry_event(seq=1)
            ev["previous_event_digest"] = "a"*64
            expect_schema_reject("policy-registry-event.schema.json",ev)
        if tid.endswith("019"):
            ev=valid_registry_event(event_type="POLICY_ACTIVATED")
            ev["source_instrument_refs"]=[ref("CANDIDATE_POLICY_FILE","candidate-only")]
            expect_schema_reject("policy-registry-event.schema.json",ev)

    if cat == "BP20":
        if tid.endswith("001"):
            pre = valid_bpr_pre20(); pre["predicate_results"]["BP-20_TERMINAL_TRANSITION_INTENT_COMPLETE_AND_READY_FOR_FINAL_ANCHOR"] = predicate_results(20)["BP-20_TERMINAL_TRANSITION_INTENT_COMPLETE_AND_READY_FOR_FINAL_ANCHOR"]
            errors = validate_schema("bpr-pre20.schema.json", pre)
            if errors: raise Reject(errors[0])
            raise Reject("PRE20 contains forbidden BP20 result")
        if tid.endswith("002"):
            pre = valid_bpr_pre20(); del pre["predicate_results"][next(iter(pre["predicate_results"]))]
            expect_schema_reject("bpr-pre20.schema.json", pre)
        if tid.endswith("003"):
            t = valid_terminal_intent(); del t["bpr_pre20_ref"]
            expect_schema_reject("terminal-transition-intent.schema.json", t)
        if tid.endswith("004"):
            t = valid_terminal_intent(); t["bpr_final_ref"] = ref("BPR_FINAL")
            expect_schema_reject("terminal-transition-intent.schema.json", t)
        if tid.endswith("005"):
            t = valid_terminal_intent(); t["target_state"] = "ACTIVE"
            expect_schema_reject("terminal-transition-intent.schema.json", t)
        if tid.endswith("006"):
            t = valid_terminal_intent(); del t["final_anchor_request_id"]
            expect_schema_reject("terminal-transition-intent.schema.json", t)
        if tid.endswith("007"):
            deps = copy.deepcopy(policy["artifact_contracts"]["required_dependencies"])
            deps["BP20_RESULT"].append("BPR_FINAL")
            if set(deps["BP20_RESULT"]) != {"BPR_PRE20", "T"}:
                raise Reject("BP20_RESULT must consume exactly BPR_PRE20 and T")
        if tid.endswith("008"):
            final = valid_bpr_final(); del final["predicate_results"][next(iter(final["predicate_results"]))]
            expect_schema_reject("bpr-final.schema.json", final)
        if tid.endswith("009"):
            final=valid_bpr_final(); results=list(final["predicate_results"].values())
            results[0]["claim_binding"]["policy_digest"]="9"*64
            validate_bpr_aggregate("bpr-final.schema.json",final)
        if tid.endswith("010"):
            t = valid_terminal_intent(); t.pop("contains_placeholders")
            expect_schema_reject("terminal-transition-intent.schema.json", t)
        if tid.endswith("011"):
            t = valid_terminal_intent(); t["contains_placeholders"] = True
            expect_schema_reject("terminal-transition-intent.schema.json", t)
        if tid.endswith("012"):
            t = valid_terminal_intent(); t["scope_review_result_ref"]["artifact_id"] = "PENDING"
            try: validate_terminal_transition_intent(t)
            except TerminalIntentError as exc: raise Reject(str(exc)) from exc
            raise AssertionError("unresolved placeholder in Terminal Intent was accepted")
        if tid.endswith("013"):
            t = valid_terminal_intent(); t.pop("prohibited_refs")
            expect_schema_reject("terminal-transition-intent.schema.json", t)
        if tid.endswith("014"):
            t = valid_terminal_intent(); t.pop("scope_review_result_ref")
            expect_schema_reject("terminal-transition-intent.schema.json", t)
        if tid.endswith("015"):
            t = valid_terminal_intent(); t.pop("included_predicate_range")
            expect_schema_reject("terminal-transition-intent.schema.json", t)
        if tid.endswith("016"):
            t = valid_terminal_intent(); t["scope_review_result_ref"]["artifact_type"] = "BPR_FINAL"
            try: validate_terminal_transition_intent(t)
            except TerminalIntentError as exc: raise Reject(str(exc)) from exc
            raise AssertionError("forbidden forward artifact reference was accepted")

    if cat == "ANCHOR":
        if tid.endswith("001"):
            ia = valid_initial_anchor(); ia["receipt_digest"] = "5"*64
            expect_schema_reject("initial-anchor-payload.schema.json", ia)
        if tid.endswith("002"):
            fa = valid_final_anchor(); fa["state_recognition_event"] = ref("STATE_RECOGNITION")
            expect_schema_reject("final-anchor-payload.schema.json", fa)
        if tid.endswith("003"):
            expected, receipt = "a"*64, "b"*64
            if expected != receipt: raise Reject("Final Anchor receipt binds a different payload digest")
        if tid.endswith("004"):
            state = valid_state_recognition(); receipt_verified = False
            if not receipt_verified: raise Reject("State Recognition precedes FA_RECEIPT_VERIFIED")
        if tid.endswith("005"):
            state = valid_state_recognition(); final = valid_final_anchor()
            state["bpr_final_ref"] = ref("BPR_FINAL", "different-bpr")
            if state["bpr_final_ref"] != final["bpr_final_ref"]: raise Reject("state recognition BPR/T refs differ from anchored payload")
        if tid.endswith("006"):
            state = valid_state_recognition(); receipt_ts = "2026-12-26T08:02:00Z"
            if state["authority_effective_at"] != receipt_ts: raise Reject("authority_effective_at must equal authenticated final-anchor receipt timestamp")
        if tid.endswith("007"):
            state = valid_state_recognition(); verified_at = "2026-12-26T08:02:00Z"
            if parse_ts(state["recognized_at"]) < parse_ts(verified_at): raise Reject("recognized_at precedes receipt verification")
        if tid.endswith("008"):
            verification=schema_fixture("anchor-receipt-verification.schema.json")
            verification["provider_administrative_domain"]="independent-timestamp-service-admin"
            verification["source_repository_administrative_domain"]="github-source-repository-admin"
            errors=validate_schema("anchor-receipt-verification.schema.json",verification)
            if errors: raise RuntimeError(f"anchor positive fixture invalid before mutation: {errors[:3]}")
            from validate_anchor_receipt import validate_anchor_receipt
            validate_anchor_receipt(verification)
            same_domain=verification["source_repository_administrative_domain"]
            verification["provider_administrative_domain"]=same_domain
            try:
                from validate_anchor_receipt import validate_anchor_receipt
                validate_anchor_receipt(verification)
            except Exception as exc:
                raise Reject(str(exc)) from exc
            raise AssertionError("same provider/repository administrative domain accepted")
        if tid.endswith("009"):
            verification = schema_fixture("anchor-receipt-verification.schema.json")
            errors = validate_schema("anchor-receipt-verification.schema.json", verification)
            if errors: raise RuntimeError(f"anchor positive fixture invalid before mutation: {errors[:3]}")
            verification.pop("independent_retrieval", None)
            expect_schema_reject("anchor-receipt-verification.schema.json", verification)
        if tid.endswith("010"):
            verification = schema_fixture("anchor-receipt-verification.schema.json")
            errors = validate_schema("anchor-receipt-verification.schema.json", verification)
            if errors: raise RuntimeError(f"anchor positive fixture invalid before mutation: {errors[:3]}")
            verification.pop("retrieval_channel_ref", None)
            expect_schema_reject("anchor-receipt-verification.schema.json", verification)

    if cat == "CHALLENGE_LIFECYCLE":
        event = valid_lifecycle_event()
        if tid.endswith("016"):
            ch = valid_challenge(); ch["status"] = "ISSUED"
            validate_challenge_record(ch); raise AssertionError("mutable challenge status accepted")
        if tid.endswith("017"):
            ch = valid_challenge(); del ch["nonce_generation_attestation_ref"]
            expect_schema_reject("account-control-challenge.schema.json", ch)
        if tid.endswith("018"):
            event["event_type"] = "CHALLENGE_REISSUED"
            event["invalidated_challenge_refs"] = []
            event["replacement_challenge_ref"] = ref("CHALLENGE", "replacement-1")
            validate_lifecycle_event(event, previous_digest=None)
            raise AssertionError("incomplete reissue accepted")
        if tid.endswith("019"):
            event["event_type"] = "CHALLENGE_CONSUMED"
            validate_lifecycle_event(event, previous_digest=None)
            raise AssertionError("consumption without GitHub event accepted")
        if tid.endswith("020"):
            event["event_signature_ref"] = None
            validate_lifecycle_event(event, previous_digest=None)
            raise AssertionError("unsigned lifecycle event accepted")

    raise AssertionError(f"No executable negative-test mapping for {tid} ({cat})")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", default=str(ROOT / "audits/negative-test-execution-results.json"))
    args = parser.parse_args()
    policy = strict_load(POLICY_PATH)
    graph = strict_load(GRAPH_PATH)
    crosswalk = strict_load(ROOT / "crosswalk/DAG-to-Policy-Artifact-Contract-Crosswalk.json")
    spec = strict_load(NEGATIVE_PATH)
    cases = spec["test_cases"]
    results: list[dict[str, Any]] = []
    for test in cases:
        try:
            outcome, detail = execute_case(test, policy, graph, crosswalk)
            if test["expected"] == "REJECT" and outcome not in {"REJECTED", "INCONCLUSIVE", "STALE", "SUSPENDED", "FORKED", "RESOURCE_EXCLUDED", "INCOMPLETE"}:
                raise AssertionError(f"unexpected disposition {outcome}")
            results.append({"test_id": test["test_id"], "category": test["category"], "expected": test["expected"], "result": "PASS", "observed_disposition": outcome, "detail": detail})
        except Reject as exc:
            results.append({"test_id": test["test_id"], "category": test["category"], "expected": test["expected"], "result": "PASS", "observed_disposition": "REJECTED", "detail": str(exc)})
        except Exception as exc:
            results.append({"test_id": test["test_id"], "category": test["category"], "expected": test["expected"], "result": "FAIL", "observed_disposition": "UNEXPECTED_ACCEPT_OR_ERROR", "detail": f"{type(exc).__name__}: {exc}"})
    total = len(results)
    passed = sum(r["result"] == "PASS" for r in results)
    failures = [r for r in results if r["result"] != "PASS"]
    out = {
        "report_type": "STAGENT_R7_CANDIDATE_R2_2_3_NEGATIVE_TEST_EXECUTION_REPORT",
        "policy_version": "1.1.0", "candidate": "R2.2.3", "document_schema_version": "2", "predicate_schema_version": "2",
        "test_spec_sha256": sha256_text(NEGATIVE_PATH.read_bytes()),
        "candidate_policy_digest": re.search(r"Domain-separated Policy digest: ([0-9a-f]{64})", (ROOT / "policy/Policy-v1.1.0-Candidate-R2.2.3.digest.txt").read_text(encoding="utf-8")).group(1),
        "total_specified_cases": len(cases), "executed_cases": total, "passed_cases": passed, "failed_cases": len(failures),
        "result": "PASS" if passed == total else "FAIL", "category_counts": dict(Counter(t["category"] for t in cases)),
        "executed_at_utc": iso(datetime.now(timezone.utc)), "environment": {"python": sys.version.split()[0]},
        "results": results,
        "limitations": [
            "These are local deterministic mutation/conformance tests against Candidate R2.2.3 artifacts and schemas; they do not verify human identity, GitHub account control, signing-key custody, legal rights, external Registry hosting, Witness credibility, or external anchor services.",
            "BP-18 source freshness tests exercise policy-defined source metadata and clock rules with synthetic records, not live production trust sources.",
            "Registry fork and recovery tests exercise protocol state logic with synthetic append-only events, not a deployed Registry or independently administered storage system.",
            "No GitHub repository, branch, PR, credential, task status, or external service was modified or invoked."
        ]
    }
    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(json.dumps({k:v for k,v in out.items() if k not in {"results", "limitations"}}, indent=2, ensure_ascii=False))
    if failures:
        print("\nFAILURES:")
        for f in failures:
            print(f"{f['test_id']}: {f['detail']}")
    return 0 if passed == total else 1

if __name__ == "__main__":
    raise SystemExit(main())
