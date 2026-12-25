#!/usr/bin/env python3
"""Negative mutation tests for the complete Stagent R-7 bootstrap DAG."""
from __future__ import annotations

import copy
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from typing import Callable

ROOT = Path(__file__).resolve().parents[2]
GRAPH = ROOT / "docs/governance/audit-registry/r7-policy-v1.1.0-bp20-dependency-fix/bp20-dag/r7-bootstrap-dependency-graph.json"
VALIDATOR = ROOT / "scripts/governance/validate_r7_bootstrap_dag.py"


class BootstrapDagValidatorTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.original = json.loads(GRAPH.read_text(encoding="utf-8"))

    def run_candidate(self, candidate: dict) -> subprocess.CompletedProcess[str]:
        with tempfile.TemporaryDirectory(prefix="r7-dag-test-") as tmp:
            candidate_path = Path(tmp) / "candidate.json"
            candidate_path.write_text(
                json.dumps(candidate, indent=2) + "\n", encoding="utf-8"
            )
            return subprocess.run(
                [sys.executable, str(VALIDATOR), str(candidate_path)],
                text=True,
                capture_output=True,
                check=False,
            )

    def assert_rejected(self, mutate: Callable[[dict], None], expected_text: str) -> None:
        candidate = copy.deepcopy(self.original)
        mutate(candidate)
        result = self.run_candidate(candidate)
        self.assertNotEqual(result.returncode, 0, msg=result.stdout + result.stderr)
        self.assertIn(expected_text, result.stderr)

    def test_canonical_graph_passes_all_semantic_and_topology_checks(self) -> None:
        result = subprocess.run(
            [sys.executable, str(VALIDATOR), str(GRAPH)],
            text=True,
            capture_output=True,
            check=False,
        )
        self.assertEqual(result.returncode, 0, msg=result.stdout + result.stderr)
        self.assertIn("RESULT=PASS", result.stdout)
        self.assertIn("TOPOLOGY=ACYCLIC", result.stdout)
        self.assertIn("NODE_COUNT=19", result.stdout)
        self.assertIn("EDGE_COUNT=64", result.stdout)
        self.assertIn("REQUIRED_EDGE_COUNT=64", result.stdout)

    def test_every_required_direct_edge_is_individually_enforced(self) -> None:
        total_edges = 0
        for dependent, parents in self.original["dependencies"].items():
            for prerequisite in parents:
                total_edges += 1
                candidate = copy.deepcopy(self.original)
                candidate["dependencies"][dependent].remove(prerequisite)
                result = self.run_candidate(candidate)
                self.assertNotEqual(
                    result.returncode, 0,
                    msg=f"removed edge {prerequisite} -> {dependent} was accepted: "
                        + result.stdout + result.stderr,
                )
                self.assertIn(f"dependency mismatch for {dependent}", result.stderr)
        self.assertEqual(total_edges, 64)

    def test_unexpected_extra_dependency_is_rejected(self) -> None:
        def mutate(data: dict) -> None:
            data["dependencies"]["IDV"].append("P")
        self.assert_rejected(mutate, "dependency mismatch for IDV")

    def test_missing_required_node_is_rejected(self) -> None:
        def mutate(data: dict) -> None:
            data["nodes"].remove("S")
            del data["dependencies"]["S"]
        self.assert_rejected(mutate, "required node set mismatch")

    def test_missing_policy_to_scope_edge_is_rejected(self) -> None:
        def mutate(data: dict) -> None:
            data["dependencies"]["S"] = []
        self.assert_rejected(mutate, "dependency mismatch for S")

    def test_missing_scope_to_account_challenge_edge_is_rejected(self) -> None:
        def mutate(data: dict) -> None:
            data["dependencies"]["ACCTV"] = ["P"]
        self.assert_rejected(mutate, "dependency mismatch for ACCTV")

    def test_missing_policy_claim_input_to_account_challenge_is_rejected(self) -> None:
        def mutate(data: dict) -> None:
            data["dependencies"]["ACCTV"] = ["S"]
        self.assert_rejected(mutate, "dependency mismatch for ACCTV")

    def test_missing_final_payload_to_receipt_edge_is_rejected(self) -> None:
        def mutate(data: dict) -> None:
            data["dependencies"]["FA_RECEIPT_VERIFIED"] = []
        self.assert_rejected(mutate, "dependency mismatch for FA_RECEIPT_VERIFIED")

    def test_missing_verified_receipt_to_state_edge_is_rejected(self) -> None:
        def mutate(data: dict) -> None:
            data["dependencies"]["STATE_RECOGNITION"] = ["BPR_FINAL", "T"]
        self.assert_rejected(mutate, "dependency mismatch for STATE_RECOGNITION")

    def test_missing_forbidden_dependency_policy_is_rejected(self) -> None:
        def mutate(data: dict) -> None:
            del data["forbidden_dependencies"]
        self.assert_rejected(mutate, "top-level fields mismatch")

    def test_reduced_forbidden_dependency_policy_is_rejected(self) -> None:
        def mutate(data: dict) -> None:
            data["forbidden_dependencies"].pop()
        self.assert_rejected(mutate, "forbidden dependency policy mismatch")

    def test_forbidden_dependency_in_graph_is_rejected(self) -> None:
        def mutate(data: dict) -> None:
            data["dependencies"]["T"].append("BPR_FINAL")
        self.assert_rejected(mutate, "forbidden dependency edge(s) present")

    def test_missing_bp20_pre_report_edge_is_rejected(self) -> None:
        def mutate(data: dict) -> None:
            data["dependencies"]["T"].remove("BPR_PRE20")
        self.assert_rejected(mutate, "dependency mismatch for T")

    def test_duplicate_nodes_are_rejected(self) -> None:
        def mutate(data: dict) -> None:
            data["nodes"].append("P")
        self.assert_rejected(mutate, "duplicate node")

    def test_unknown_dependency_is_rejected(self) -> None:
        def mutate(data: dict) -> None:
            data["dependencies"]["S"].append("UNKNOWN")
        self.assert_rejected(mutate, "unknown dependency")

    def test_cycle_is_rejected(self) -> None:
        def mutate(data: dict) -> None:
            data["dependencies"]["P"].append("S")
        self.assert_rejected(mutate, "cycle detected")

    def test_duplicate_json_keys_are_rejected(self) -> None:
        raw = GRAPH.read_text(encoding="utf-8").replace(
            '"version": "2",', '"version": "2",\n  "version": "2",', 1
        )
        with tempfile.TemporaryDirectory(prefix="r7-dag-duplicate-json-") as tmp:
            candidate_path = Path(tmp) / "duplicate-key.json"
            candidate_path.write_text(raw, encoding="utf-8")
            result = subprocess.run(
                [sys.executable, str(VALIDATOR), str(candidate_path)],
                text=True,
                capture_output=True,
                check=False,
            )
        self.assertNotEqual(result.returncode, 0, msg=result.stdout + result.stderr)
        self.assertIn("duplicate JSON key", result.stderr)


if __name__ == "__main__":
    unittest.main(verbosity=2)
