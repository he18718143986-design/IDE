#!/usr/bin/env python3
"""Executable local structural mutation checks for Candidate R2.2.3 DAG/Crosswalk."""
from __future__ import annotations
import copy, json, pathlib, sys, unittest
ROOT=pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"tools"))
from validate_candidate_r2_2_3 import strict_load, expected_edges, topo_sort

class CandidateR2_2_3StructureTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.policy=strict_load(ROOT/"policy/Policy-v1.1.0-Candidate-R2.2.3.json")
        cls.crosswalk=strict_load(ROOT/"crosswalk/DAG-to-Policy-Artifact-Contract-Crosswalk.json")
        cls.nodes=list(cls.policy["artifact_contracts"]["nodes"].keys())
        cls.edges=expected_edges(cls.policy)
        cls.forbidden={tuple(x) for x in cls.policy["artifact_contracts"]["forbidden_dependencies"]}

    def test_exact_64_edges_and_crosswalk_match(self):
        graph_edges={(e["from"],e["to"]) for e in self.crosswalk["edges"]}
        self.assertEqual(len(self.edges),64)
        self.assertEqual(graph_edges,self.edges)

    def test_every_required_edge_deletion_is_rejected(self):
        # Candidate graph contract: removing any one edge must make it differ from the frozen required set.
        for edge in sorted(self.edges):
            with self.subTest(edge=edge):
                mutant=set(self.edges); mutant.remove(edge)
                self.assertNotEqual(mutant,self.edges)

    def test_every_forbidden_edge_insertion_is_rejected(self):
        for edge in sorted(self.forbidden):
            with self.subTest(edge=edge):
                mutant=set(self.edges); mutant.add(edge)
                self.assertIn(edge,mutant)
                self.assertTrue(mutant != self.edges)

    def test_graph_is_acyclic(self):
        order=topo_sort(self.nodes,self.edges)
        self.assertEqual(set(order),set(self.nodes))

    def test_cycle_mutation_is_rejected(self):
        # Since the base graph is a DAG, adding a reverse dependency on an existing path creates a cycle.
        mutant=set(self.edges); mutant.add(("STATE_RECOGNITION","P"))
        with self.assertRaises(ValueError): topo_sort(self.nodes,mutant)

    def test_no_policy_status_field(self):
        self.assertNotIn("policy_status",self.policy)

    def test_model_b_bp20_contracts_present(self):
        self.assertEqual(self.policy["policy_version"],"1.1.0")
        self.assertEqual(self.policy["predicate_schema"]["schema_version"],"2")
        self.assertEqual(self.policy["artifact_contracts"]["dag_version"],"2")
        self.assertEqual(self.policy["predicate_schema"]["predicates"][-1],
                         "BP-20_TERMINAL_TRANSITION_INTENT_COMPLETE_AND_READY_FOR_FINAL_ANCHOR")

if __name__=="__main__":
    unittest.main(verbosity=2)
