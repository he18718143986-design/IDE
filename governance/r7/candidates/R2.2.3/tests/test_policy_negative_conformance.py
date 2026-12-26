"""171 executable Candidate R2.2.3 policy/artifact negative conformance tests."""
from __future__ import annotations
import importlib.util
import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TOOL = ROOT / "tools/execute_negative_tests.py"
spec = importlib.util.spec_from_file_location("r7_candidate_r2_negative", TOOL)
if spec is None or spec.loader is None:
    raise RuntimeError("cannot load Candidate R2.2.3 negative test harness")
harness = importlib.util.module_from_spec(spec)
spec.loader.exec_module(harness)

POLICY = harness.strict_load(harness.POLICY_PATH)
GRAPH = harness.strict_load(harness.GRAPH_PATH)
CROSSWALK = harness.strict_load(ROOT / "crosswalk/DAG-to-Policy-Artifact-Contract-Crosswalk.json")
CASES = harness.strict_load(harness.NEGATIVE_PATH)["test_cases"]


def expected_outcome(case):
    tid = case["test_id"]
    if tid.startswith("NEG-BP18-"):
        n = int(tid.rsplit("-", 1)[1])
        if 1 <= n <= 5 or 7 <= n <= 9: return "INCONCLUSIVE"
        if 10 <= n <= 14: return "STALE"
        if n == 15: return "INCOMPLETE"
        if n == 16: return "SUSPENDED"
        if n == 17: return "RESOURCE_EXCLUDED"
    if tid == "NEG-REGISTRY-005": return "FORKED"
    if tid == "NEG-REGISTRY-010": return "BLOCKED"
    if tid == "NEG-REGISTRY-011": return "SUSPENDED"
    return "REJECTED"


class CandidateR2_2NegativeConformanceTests(unittest.TestCase):
    def run_case(self, case):
        try:
            outcome, detail = harness.execute_case(case, POLICY, GRAPH, CROSSWALK)
        except harness.Reject as exc:
            outcome, detail = "REJECTED", str(exc)
        self.assertEqual(outcome, expected_outcome(case), msg=detail)


def make_test(case):
    def test(self):
        self.run_case(case)
    test.__name__ = "test_" + case["test_id"].lower().replace("-", "_")
    test.__doc__ = f"{case['test_id']}: {case['mutation']}"
    return test


for _case in CASES:
    setattr(CandidateR2_2NegativeConformanceTests, "test_" + _case["test_id"].lower().replace("-", "_"), make_test(_case))

if __name__ == "__main__":
    unittest.main(verbosity=2)
