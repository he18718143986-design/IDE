#!/usr/bin/env python3
"""Validate the complete R-7 bootstrap DAG against fixed normative dependencies."""
from __future__ import annotations

import argparse
import json
import sys
from collections import deque
from pathlib import Path
from typing import Any

EXPECTED_SCHEMA = "STAGENT-R7-BOOTSTRAP-DAG"
EXPECTED_GRAPH_VERSION = "2"
EXPECTED_EDGE_DIRECTION = "dependency_to_dependent"

EXPECTED_DEPENDENCIES: dict[str, frozenset[str]] = {
    "P": frozenset(),
    "S": frozenset({"P"}),
    "IDV": frozenset(),
    "ACCTV": frozenset({"P", "S"}),
    "KEYBIND": frozenset({"IDV"}),
    "E0": frozenset({"P", "S", "IDV", "ACCTV", "KEYBIND"}),
    "D": frozenset({"P", "S", "E0"}),
    "SIG": frozenset({"D", "KEYBIND"}),
    "WITNESS": frozenset({"D", "SIG"}),
    "E1": frozenset({"P", "S", "E0", "D", "SIG", "WITNESS"}),
    "IA_PAYLOAD": frozenset({"P", "S", "E0", "D", "SIG", "E1"}),
    "IA_RECEIPT_VERIFIED": frozenset({"IA_PAYLOAD"}),
    "BPR_PRE20": frozenset({"P", "S", "E0", "D", "SIG", "E1", "IA_RECEIPT_VERIFIED"}),
    "T": frozenset({"P", "S", "E0", "D", "SIG", "E1", "IA_RECEIPT_VERIFIED", "BPR_PRE20"}),
    "BP20_RESULT": frozenset({"BPR_PRE20", "T"}),
    "BPR_FINAL": frozenset({"BPR_PRE20", "T", "BP20_RESULT"}),
    "FA_PAYLOAD": frozenset({"P", "S", "E0", "D", "SIG", "E1", "IA_RECEIPT_VERIFIED", "BPR_PRE20", "T", "BP20_RESULT", "BPR_FINAL"}),
    "FA_RECEIPT_VERIFIED": frozenset({"FA_PAYLOAD"}),
    "STATE_RECOGNITION": frozenset({"FA_RECEIPT_VERIFIED", "BPR_FINAL", "T"}),
}
EXPECTED_NODES = frozenset(EXPECTED_DEPENDENCIES)
EXPECTED_REQUIRED_EDGES = frozenset(
    (parent, dependent)
    for dependent, parents in EXPECTED_DEPENDENCIES.items()
    for parent in parents
)
EXPECTED_FORBIDDEN_EDGES = frozenset({
    ("BPR_FINAL", "T"),
    ("FA_RECEIPT_VERIFIED", "FA_PAYLOAD"),
    ("STATE_RECOGNITION", "FA_PAYLOAD"),
})
EXPECTED_TOP_LEVEL_KEYS = {
    "schema", "version", "edge_direction", "nodes",
    "dependencies", "forbidden_dependencies",
}


class DuplicateJsonKey(ValueError):
    pass


def reject_duplicate_keys(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    result: dict[str, Any] = {}
    for key, value in pairs:
        if key in result:
            raise DuplicateJsonKey(f"duplicate JSON key: {key}")
        result[key] = value
    return result


def fail(message: str) -> None:
    raise ValueError(message)


def validate_graph(data: Any) -> tuple[list[str], int]:
    if not isinstance(data, dict):
        fail("top-level JSON value must be an object")

    actual_keys = set(data)
    if actual_keys != EXPECTED_TOP_LEVEL_KEYS:
        missing = sorted(EXPECTED_TOP_LEVEL_KEYS - actual_keys)
        unexpected = sorted(actual_keys - EXPECTED_TOP_LEVEL_KEYS)
        fail(f"top-level fields mismatch; missing={missing}, unexpected={unexpected}")

    if data["schema"] != EXPECTED_SCHEMA:
        fail(f"unsupported schema: {data['schema']!r}")
    if data["version"] != EXPECTED_GRAPH_VERSION:
        fail(f"unsupported graph version: {data['version']!r}")
    if data["edge_direction"] != EXPECTED_EDGE_DIRECTION:
        fail(f"unsupported edge direction: {data['edge_direction']!r}")

    nodes = data["nodes"]
    if not isinstance(nodes, list) or any(not isinstance(node, str) for node in nodes):
        fail("nodes must be a list of strings")
    if len(nodes) != len(set(nodes)):
        fail("duplicate node")

    node_set = set(nodes)
    if node_set != EXPECTED_NODES:
        missing = sorted(EXPECTED_NODES - node_set)
        unexpected = sorted(node_set - EXPECTED_NODES)
        fail(f"required node set mismatch; missing={missing}, unexpected={unexpected}")

    deps = data["dependencies"]
    if not isinstance(deps, dict) or set(deps) != node_set:
        actual = set(deps) if isinstance(deps, dict) else set()
        missing = sorted(node_set - actual)
        unexpected = sorted(actual - node_set)
        fail(f"dependencies must define every required node exactly once; missing={missing}, unexpected={unexpected}")

    edges: set[tuple[str, str]] = set()
    children = {node: [] for node in nodes}
    in_degree: dict[str, int] = {}

    for dependent, parents in deps.items():
        if not isinstance(parents, list) or any(not isinstance(parent, str) for parent in parents):
            fail(f"dependencies[{dependent}] must be a list of strings")
        if len(parents) != len(set(parents)):
            fail(f"duplicate dependency in {dependent}")
        in_degree[dependent] = len(parents)

        for prerequisite in parents:
            if prerequisite not in node_set:
                fail(f"unknown dependency {prerequisite} -> {dependent}")
            if prerequisite == dependent:
                fail(f"self-cycle at {dependent}")
            edges.add((prerequisite, dependent))
            children[prerequisite].append(dependent)

    forbidden_raw = data["forbidden_dependencies"]
    if not isinstance(forbidden_raw, list):
        fail("forbidden_dependencies must be a list")

    forbidden_list: list[tuple[str, str]] = []
    for edge in forbidden_raw:
        if not isinstance(edge, list) or len(edge) != 2 or any(not isinstance(part, str) for part in edge):
            fail(f"malformed forbidden edge: {edge!r}")
        forbidden_list.append((edge[0], edge[1]))

    if len(forbidden_list) != len(set(forbidden_list)):
        fail("duplicate forbidden dependency declaration")
    if set(forbidden_list) != EXPECTED_FORBIDDEN_EDGES:
        missing = sorted(EXPECTED_FORBIDDEN_EDGES - set(forbidden_list))
        unexpected = sorted(set(forbidden_list) - EXPECTED_FORBIDDEN_EDGES)
        fail(f"forbidden dependency policy mismatch; missing={missing}, unexpected={unexpected}")

    present_forbidden = sorted(edges & EXPECTED_FORBIDDEN_EDGES)
    if present_forbidden:
        formatted = ", ".join(f"{left} -> {right}" for left, right in present_forbidden)
        fail(f"forbidden dependency edge(s) present: {formatted}")

    # Check topology before exact-map comparison so cycle mutations are
    # explicitly reported as cycles rather than only as unexpected edges.
    queue = deque(node for node in nodes if in_degree[node] == 0)
    order: list[str] = []
    while queue:
        node = queue.popleft()
        order.append(node)
        for child in children[node]:
            in_degree[child] -= 1
            if in_degree[child] == 0:
                queue.append(child)

    if len(order) != len(nodes):
        cyclic = [node for node, degree in in_degree.items() if degree > 0]
        fail("cycle detected involving: " + ", ".join(cyclic))

    # Enforce the entire normative direct-dependency map. This is independent
    # of the input JSON, so deleting any required edge cannot self-authorize.
    for dependent, expected_parents in EXPECTED_DEPENDENCIES.items():
        actual_parents = set(deps[dependent])
        missing = sorted(expected_parents - actual_parents)
        unexpected = sorted(actual_parents - expected_parents)
        if missing or unexpected:
            fail(
                f"dependency mismatch for {dependent}; "
                f"missing={missing}, unexpected={unexpected}"
            )

    # Keep the key BP-20 terminal invariants explicit and readable.
    if set(deps["BP20_RESULT"]) != {"BPR_PRE20", "T"}:
        fail("BP20_RESULT must depend exactly on BPR_PRE20 and T")
    if set(deps["BPR_FINAL"]) != {"BPR_PRE20", "T", "BP20_RESULT"}:
        fail("BPR_FINAL must depend exactly on BPR_PRE20, T, and BP20_RESULT")
    if set(deps["FA_RECEIPT_VERIFIED"]) != {"FA_PAYLOAD"}:
        fail("FA_RECEIPT_VERIFIED must depend exactly on FA_PAYLOAD")
    if set(deps["STATE_RECOGNITION"]) != {"FA_RECEIPT_VERIFIED", "BPR_FINAL", "T"}:
        fail("STATE_RECOGNITION must depend exactly on FA_RECEIPT_VERIFIED, BPR_FINAL, and T")

    return order, len(edges)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "graph",
        nargs="?",
        default=str(
            Path(__file__).resolve().parents[2]
            / "docs/governance/audit-registry/r7-policy-v1.1.0-bp20-dependency-fix/bp20-dag/r7-bootstrap-dependency-graph.json"
        ),
        help="path to the DAG JSON (defaults to the repository's canonical graph)",
    )
    args = parser.parse_args()

    try:
        data = json.loads(
            Path(args.graph).read_text(encoding="utf-8"),
            object_pairs_hook=reject_duplicate_keys,
        )
        order, edge_count = validate_graph(data)
    except (OSError, json.JSONDecodeError, DuplicateJsonKey, ValueError) as exc:
        print(f"FAIL: {exc}", file=sys.stderr)
        return 1

    print("RESULT=PASS")
    print("TOPOLOGY=ACYCLIC")
    print(f"NODE_COUNT={len(data['nodes'])}")
    print(f"EDGE_COUNT={edge_count}")
    print(f"REQUIRED_EDGE_COUNT={len(EXPECTED_REQUIRED_EDGES)}")
    print(f"FORBIDDEN_EDGE_RULE_COUNT={len(EXPECTED_FORBIDDEN_EDGES)}")
    print("TOPOLOGICAL_ORDER=" + " -> ".join(order))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
