"""Schema-valid single-point mutation tests for BP-20 Terminal Intent and Registry recovery."""
from __future__ import annotations
import copy
import json
import sys
import unittest
from pathlib import Path
from jsonschema import Draft202012Validator, FormatChecker, RefResolver

ROOT = Path(__file__).resolve().parents[1]
SCHEMA_DIR = ROOT / "schemas"
sys.path.insert(0, str(ROOT / "tools"))
from validate_terminal_transition_intent import validate_terminal_transition_intent, TerminalIntentError
from validate_fork_recovery import validate_fork_recovery, ForkRecoveryError


def _schema_validator(name: str) -> Draft202012Validator:
    schema = json.loads((SCHEMA_DIR / name).read_text(encoding="utf-8"))
    store = {}
    for path in SCHEMA_DIR.glob("*.json"):
        if path.name == "schema-version-matrix.json":
            continue
        obj = json.loads(path.read_text(encoding="utf-8"))
        store[path.name] = obj
        if "$id" in obj:
            store[obj["$id"]] = obj
            store[obj["$id"] + "#"] = obj
    resolver = RefResolver(base_uri=(SCHEMA_DIR / name).as_uri(), referrer=schema, store=store)
    return Draft202012Validator(schema, resolver=resolver, format_checker=FormatChecker())


def _ref(kind: str, ident: str, digest: str) -> dict[str, str]:
    return {"artifact_type": kind, "artifact_id": ident, "schema_version": "2", "digest": digest}


def valid_terminal_intent() -> dict:
    return {
        "record_type": "TERMINAL_TRANSITION_INTENT",
        "document_schema_version": "2",
        "policy_version": "1.1.0",
        "predicate_schema_version": "2",
        "claim_id": "claim-r223",
        "declaration_version": "1",
        "policy_digest": "c" * 64,
        "scope_manifest_digest": "d" * 64,
        "e0_digest": "e" * 64,
        "e1_digest": "f" * 64,
        "declaration_digest": "1" * 64,
        "signature_digest": "2" * 64,
        "initial_anchor_verification_ref": _ref("INITIAL_ANCHOR_RECEIPT_VERIFICATION", "ia-verify-1", "3" * 64),
        "bpr_pre20_ref": _ref("BPR_PRE20", "bpr-pre20-1", "4" * 64),
        "target_state": "AUTHORITY_ESTABLISHED_MODEL_B_ASSUMPTION",
        "final_anchor_request_id": "fa-request-1",
        "authority_effective_at_rule": "AUTHENTICATED_FINAL_ANCHOR_RECEIPT_TIMESTAMP_AFTER_INDEPENDENT_RECEIPT_VERIFICATION",
        "created_at": "2026-12-26T10:00:00Z",
        "intent_digest": "5" * 64,
        "prohibited_refs": ["BPR_FINAL", "BP20_RESULT", "FINAL_ANCHOR_RECEIPT", "STATE_RECOGNITION_EVENT"],
        "contains_placeholders": False,
        "policy_ref": _ref("POLICY_CANONICAL_ARTIFACT", "policy-v1.1.0", "c" * 64),
        "scope_manifest_ref": _ref("PROJECT_SCOPE_MANIFEST", "scope-1", "d" * 64),
        "e0_ref": _ref("E0_PRE_SIGNING_MANIFEST", "e0-1", "e" * 64),
        "declaration_ref": _ref("FOUNDER_GENESIS_DECLARATION", "declaration-1", "1" * 64),
        "signature_ref": _ref("DETACHED_DECLARATION_SIGNATURE", "signature-1", "2" * 64),
        "e1_ref": _ref("E1_POST_SIGNING_MANIFEST", "e1-1", "f" * 64),
        "scope_review_result_ref": _ref("SCOPE_REVIEW_RESULT", "scope-review-1", "6" * 64),
        "included_predicate_range": "BP-01..BP-19",
    }


def valid_fork_recovery() -> dict:
    return {
        "record_type": "POLICY_REGISTRY_FORK_RECOVERY",
        "document_schema_version": "2",
        "stream_key_digest": "a" * 64,
        "original_stream_id": "018f0000-0000-4000-8000-000000000001",
        "competing_tips": [
            {"stream_sequence": "4", "event_digest": "b" * 64, "event_ref": _ref("POLICY_REGISTRY_EVENT", "tip-a", "b" * 64)},
            {"stream_sequence": "4", "event_digest": "c" * 64, "event_ref": _ref("POLICY_REGISTRY_EVENT", "tip-b", "c" * 64)},
        ],
        "fork_detected_at": "2026-12-26T10:00:00Z",
        "recovery_mode": "UNIQUE_CRYPTOGRAPHIC_RECONSTRUCTION",
        "source_evidence_refs": [_ref("REGISTRY_SOURCE_EVENT", "source-1", "d" * 64)],
        "reconstruction_method": "Verify all signed event bytes and reconstruct one unique predecessor chain.",
        "resolution_basis": "Independent evidence proves one unique cryptographic chain; no discretionary tip preference is used.",
        "independent_verifier_subject_ref": {"subject_id": "verifier-1", "issuer_id": "issuer-1", "attestation_digest": "e" * 64},
        "verifier_signature_ref": _ref("VERIFIER_SIGNATURE", "verifier-signature-1", "f" * 64),
        "resulting_stream_id": "018f0000-0000-4000-8000-000000000002",
        "external_checkpoint_ref": _ref("EXTERNAL_STREAM_CHECKPOINT", "checkpoint-1", "1" * 64),
        "recovery_digest": "2" * 64,
        "no_silent_tip_selection": True,
        "history_rewritten": False,
    }


def valid_registry_snapshot() -> dict:
    return {
        "record_type": "POLICY_REGISTRY_STREAM_SNAPSHOT",
        "document_schema_version": "2",
        "policy_id": "STAGENT-R7-BOOTSTRAP-POLICY",
        "policy_version": "1.1.0",
        "document_schema_version_binding": "2",
        "predicate_schema_version_binding": "2",
        "project_id": "stagent",
        "governance_domain_id": "project-governance",
        "stream_id": "018f0000-0000-4000-8000-000000000003",
        "stream_key_digest": "3" * 64,
        "head_sequence": "1",
        "head_event_digest": "4" * 64,
        "derived_lifecycle_state": "CANDIDATE_RECORDED",
        "fork_state": "NONE",
        "last_checkpoint_ref": _ref("REGISTRY_CHECKPOINT", "checkpoint-1", "5" * 64),
        "snapshot_digest": "6" * 64,
        "authority_source": False,
    }


class TerminalIntentSchemaValidMutationTests(unittest.TestCase):
    def setUp(self):
        self.validator = _schema_validator("terminal-transition-intent.schema.json")

    def _baseline(self):
        value = valid_terminal_intent()
        self.assertEqual([], list(self.validator.iter_errors(value)), "unmutated Terminal Intent must be Schema-valid")
        validate_terminal_transition_intent(value)
        return value

    def _reject_schema(self, value):
        self.assertTrue(list(self.validator.iter_errors(value)), "targeted single mutation must fail Schema 2")

    def test_positive_terminal_intent_baseline_is_schema_and_semantic_valid(self):
        self._baseline()

    def test_missing_contains_placeholders_rejected(self):
        value = self._baseline(); value.pop("contains_placeholders")
        self._reject_schema(value)

    def test_contains_placeholders_true_rejected(self):
        value = self._baseline(); value["contains_placeholders"] = True
        self._reject_schema(value)

    def test_missing_prohibited_refs_rejected(self):
        value = self._baseline(); value.pop("prohibited_refs")
        self._reject_schema(value)

    def test_missing_scope_review_result_ref_rejected(self):
        value = self._baseline(); value.pop("scope_review_result_ref")
        self._reject_schema(value)

    def test_missing_included_predicate_range_rejected(self):
        value = self._baseline(); value.pop("included_predicate_range")
        self._reject_schema(value)

    def test_placeholder_in_allowed_reference_rejected_semantically(self):
        value = self._baseline(); value["scope_review_result_ref"]["artifact_id"] = "PENDING"
        self.assertEqual([], list(self.validator.iter_errors(value)), "placeholder test must remain Schema-valid before semantic check")
        with self.assertRaises(TerminalIntentError):
            validate_terminal_transition_intent(value)

    def test_forbidden_forward_artifact_hidden_in_reference_rejected(self):
        value = self._baseline(); value["scope_review_result_ref"]["artifact_type"] = "BPR_FINAL"
        self.assertEqual([], list(self.validator.iter_errors(value)), "forward-reference test must remain Schema-valid before semantic check")
        with self.assertRaises(TerminalIntentError):
            validate_terminal_transition_intent(value)


class ForkRecoverySchemaValidMutationTests(unittest.TestCase):
    def setUp(self):
        self.validator = _schema_validator("fork-recovery.schema.json")

    def _baseline(self):
        value = valid_fork_recovery()
        self.assertEqual([], list(self.validator.iter_errors(value)), "unmutated Fork Recovery must be Schema-valid")
        validate_fork_recovery(value)
        return value

    def _reject_schema(self, value):
        self.assertTrue(list(self.validator.iter_errors(value)), "targeted single mutation must fail Schema 2")

    def test_positive_fork_recovery_baseline_is_schema_and_semantic_valid(self):
        self._baseline()

    def test_missing_no_silent_tip_selection_rejected(self):
        value = self._baseline(); value.pop("no_silent_tip_selection")
        self._reject_schema(value)

    def test_false_no_silent_tip_selection_rejected(self):
        value = self._baseline(); value["no_silent_tip_selection"] = False
        self._reject_schema(value)

    def test_missing_history_rewritten_rejected(self):
        value = self._baseline(); value.pop("history_rewritten")
        self._reject_schema(value)

    def test_true_history_rewritten_rejected(self):
        value = self._baseline(); value["history_rewritten"] = True
        self._reject_schema(value)

    def test_duplicate_competing_tip_digest_rejected_semantically(self):
        value = self._baseline(); value["competing_tips"][1]["event_digest"] = value["competing_tips"][0]["event_digest"]
        self.assertEqual([], list(self.validator.iter_errors(value)), "duplicate-tip test must remain Schema-valid before semantic check")
        with self.assertRaises(ForkRecoveryError):
            validate_fork_recovery(value)


class RegistrySnapshotAuthoritySourceMutationTests(unittest.TestCase):
    def setUp(self):
        self.validator = _schema_validator("policy-registry-record.schema.json")

    def _baseline(self):
        value = valid_registry_snapshot()
        self.assertEqual([], list(self.validator.iter_errors(value)), "unmutated Registry Snapshot must be Schema-valid")
        return value

    def test_positive_registry_snapshot_baseline_is_schema_valid(self):
        self._baseline()

    def test_missing_authority_source_rejected(self):
        value = self._baseline(); value.pop("authority_source")
        self.assertTrue(list(self.validator.iter_errors(value)))

    def test_registry_snapshot_cannot_claim_authority_source(self):
        value = self._baseline(); value["authority_source"] = True
        self.assertTrue(list(self.validator.iter_errors(value)))


if __name__ == "__main__":
    unittest.main(verbosity=2)
