"""Positive-baseline and single-mutation tests for the executable BPR aggregate validator."""
from __future__ import annotations
import copy
import importlib.util
import pathlib
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
sys.path.insert(0, str(ROOT / "tests"))
import test_crosswalk_schema_contracts as fixtures
from validate_bpr_aggregate import BPRValidationError, validate_bpr_aggregate

class BprAggregateContractTests(unittest.TestCase):
    def make_report(self, record_type: str):
        file_name = "bpr-pre20.schema.json" if record_type == "BPR_PRE20" else "bpr-final.schema.json"
        report = copy.deepcopy(fixtures.FIXTURES[file_name])
        root = {
            "claim_id": "r22-claim-test", "declaration_version": "1", "policy_digest": "c"*64,
            "scope_manifest_digest": "d"*64, "e0_digest": "e"*64, "e1_digest": "f"*64,
        }
        report.update(root)
        names = __import__("json").load(open(ROOT / "policy/Policy-v1.1.0-Candidate-R2.2.3.json"))["predicate_schema"]["predicates"]
        count = 19 if record_type == "BPR_PRE20" else 20
        report["predicate_results"] = {
            name: {
                "status":"PASS", "evidence_refs":[{"artifact_type":"BPR_EVIDENCE", "artifact_id":f"ev-{i}", "schema_version":"2", "digest":"a"*64}],
                "verified_at":"2026-12-26T08:00:00Z", "verifier_subject_ref":{"subject_id":"bpr-verifier", "issuer_id":"issuer-1", "attestation_digest":"b"*64},
                "claim_binding":copy.deepcopy(root),
            } for i,name in enumerate(names[:count],1)
        }
        return report

    def test_bpr_pre20_valid_baseline_passes(self):
        result=validate_bpr_aggregate(self.make_report("BPR_PRE20"))
        self.assertEqual(result["predicate_count"],19)

    def test_bpr_final_valid_baseline_passes(self):
        result=validate_bpr_aggregate(self.make_report("BPR_FINAL"))
        self.assertEqual(result["predicate_count"],20)

    def test_any_root_binding_mismatch_rejects(self):
        report=self.make_report("BPR_FINAL")
        first=next(iter(report["predicate_results"]))
        report["predicate_results"][first]["claim_binding"]["policy_digest"]="9"*64
        with self.assertRaises(BPRValidationError): validate_bpr_aggregate(report)

    def test_missing_required_predicate_rejects(self):
        report=self.make_report("BPR_PRE20")
        report["predicate_results"].pop(next(iter(report["predicate_results"])))
        with self.assertRaises(BPRValidationError): validate_bpr_aggregate(report)

if __name__ == "__main__":
    unittest.main()
