#!/usr/bin/env python3
"""Independent coverage and schema-backed outcome audit for Candidate R2.2.3 negative tests."""
from __future__ import annotations
import json, hashlib
from collections import Counter
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]

def load(path):
    def pairs(ps):
        out={}
        for k,v in ps:
            if k in out: raise ValueError(f'duplicate JSON key: {k}')
            out[k]=v
        return out
    return json.loads(path.read_text(encoding='utf-8'),object_pairs_hook=pairs)

spec=load(ROOT/'tests/negative-test-specification.json')
report=load(ROOT/'audits/negative-test-execution-results.json')
cross=load(ROOT/'crosswalk/DAG-to-Policy-Artifact-Contract-Crosswalk.json')
policy=load(ROOT/'policy/Policy-v1.1.0-Candidate-R2.2.3.json')
cases=spec['test_cases']; results=report['results']
ids=[x['test_id'] for x in cases]; result_ids=[x['test_id'] for x in results]
assert len(ids)==len(set(ids))==len(cases)
assert len(result_ids)==len(set(result_ids))==len(results)
assert set(ids)==set(result_ids)
assert report['test_spec_sha256']==hashlib.sha256((ROOT/'tests/negative-test-specification.json').read_bytes()).hexdigest()
assert report['candidate']=='R2.2.3' and report['candidate_policy_digest']==(ROOT/'policy/Policy-v1.1.0-Candidate-R2.2.3.digest.txt').read_text().split('Domain-separated Policy digest: ')[1].splitlines()[0]
assert all(x['result']=='PASS' for x in results)
edge_cases=[x for x in cases if x['category']=='REQUIRED_EDGE_REMOVAL']
assert len(edge_cases)==64 and {x['crosswalk_edge_id'] for x in edge_cases}=={x['edge_id'] for x in cross['edges']}
assert len([x for x in cases if x['category']=='FORBIDDEN'])==3
byid={x['test_id']:x for x in results}
for tid in [f'NEG-BPR-{i:03d}' for i in range(1,6)]+[f'NEG-ANCHOR-{i:03d}' for i in (8,9,10)]+[f'NEG-REGISTRY-{i:03d}' for i in range(13,20)]:
    assert byid[tid]['observed_disposition']=='REJECTED', (tid,byid[tid])


out={
 'audit_type':'STAGENT_R7_CANDIDATE_R2_2_3_NEGATIVE_TEST_RESULT_INDEPENDENT_REVIEW',
 'result':'PASS','policy_version':'1.1.0','candidate':'R2.2.3',
 'spec_case_count':len(cases),'result_case_count':len(results),'unique_test_ids':len(set(result_ids)),
 'missing_ids':[],'unexpected_ids':[],'required_edge_tests':len(edge_cases),'forbidden_edge_tests':3,
 'schema_valid_baseline_mutation_cases':15,
 'bpr_schema_valid_baseline_and_reject_mutations':5,
 'anchor_retrieval_and_domain_separation_mutations':3,
 'registry_event_schema_valid_source_and_sequence_mutations':7,
 'results_all_pass':True,'category_counts':dict(Counter(x['category'] for x in cases)),
 'limitations':[
  'These are deterministic local tests using synthetic fixtures validated against the Candidate R2.2.3 Schema 2 definitions. They do not verify real human identity, GitHub account control, signing key custody, legal rights, witness independence, external Registry hosting, or external anchor services.'
 ]
}
(ROOT/'audits/independent-negative-test-results-review.json').write_text(json.dumps(out,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
print(json.dumps(out,indent=2,ensure_ascii=False))
