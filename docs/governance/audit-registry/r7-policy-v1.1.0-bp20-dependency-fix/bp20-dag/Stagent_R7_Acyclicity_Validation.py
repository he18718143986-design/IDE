#!/usr/bin/env python3
"""Validate the Stagent R-7 bootstrap artifact dependency graph (stdlib only)."""
from __future__ import annotations
import json
import sys
from collections import deque
from pathlib import Path

DEFAULT = Path(__file__).with_name("Stagent_R7_Bootstrap_Dependency_Graph.json")
path = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT
data = json.loads(path.read_text(encoding="utf-8"))
nodes = data["nodes"]
deps = data["dependencies"]

if len(nodes) != len(set(nodes)):
    raise SystemExit("FAIL: duplicate node")
node_set = set(nodes)
if set(deps) != node_set:
    raise SystemExit("FAIL: dependencies must define every node exactly once")

for node, parents in deps.items():
    if len(parents) != len(set(parents)):
        raise SystemExit(f"FAIL: duplicate dependency in {node}")
    for parent in parents:
        if parent not in node_set:
            raise SystemExit(f"FAIL: unknown dependency {parent} -> {node}")
        if parent == node:
            raise SystemExit(f"FAIL: self-cycle at {node}")

edges = []
children = {node: [] for node in nodes}
in_degree = {node: len(deps[node]) for node in nodes}
for node, parents in deps.items():
    for parent in parents:
        edges.append((parent, node))
        children[parent].append(node)

for edge in data.get("forbidden_dependencies", []):
    if len(edge) != 2:
        raise SystemExit(f"FAIL: malformed forbidden edge: {edge}")
    if tuple(edge) in edges:
        raise SystemExit(f"FAIL: forbidden dependency present: {edge[0]} -> {edge[1]}")

queue = deque(node for node in nodes if in_degree[node] == 0)
order = []
while queue:
    node = queue.popleft()
    order.append(node)
    for child in children[node]:
        in_degree[child] -= 1
        if in_degree[child] == 0:
            queue.append(child)

if len(order) != len(nodes):
    cyclic = [node for node, degree in in_degree.items() if degree > 0]
    raise SystemExit("FAIL: cycle detected involving: " + ", ".join(cyclic))

# Explicit BP-20 assertions: T depends on BPR_PRE20, never on BPR_FINAL.
if "BPR_PRE20" not in deps["T"]:
    raise SystemExit("FAIL: T must reference BPR_PRE20")
if "BPR_FINAL" in deps["T"]:
    raise SystemExit("FAIL: T must not reference BPR_FINAL")
if set(deps["BP20_RESULT"]) != {"BPR_PRE20", "T"}:
    raise SystemExit("FAIL: BP20_RESULT must validate exactly BPR_PRE20 and T")
if "BP20_RESULT" not in deps["BPR_FINAL"] or "T" not in deps["BPR_FINAL"]:
    raise SystemExit("FAIL: BPR_FINAL must aggregate T and BP20_RESULT")
if "BPR_FINAL" not in deps["FA_PAYLOAD"] or "T" not in deps["FA_PAYLOAD"]:
    raise SystemExit("FAIL: Final Anchor must bind BPR_FINAL and T")

print("RESULT=ACYCLIC")
print(f"NODE_COUNT={len(nodes)}")
print(f"EDGE_COUNT={len(edges)}")
print("TOPOLOGICAL_ORDER=" + " -> ".join(order))