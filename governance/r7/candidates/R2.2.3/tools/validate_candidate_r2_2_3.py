#!/usr/bin/env python3
"""Strict local structural validator for Stagent R-7 Policy v1.1.0 Candidate R2.2.3."""
from __future__ import annotations
import hashlib, json, pathlib, re, subprocess, sys
from collections import deque
from jsonschema import Draft202012Validator
ROOT=pathlib.Path(__file__).resolve().parents[1]
POLICY=ROOT/'policy/Policy-v1.1.0-Candidate-R2.2.3.json'
CANON=ROOT/'policy/Policy-v1.1.0-Candidate-R2.2.3.canonical.json'
DIGEST=ROOT/'policy/Policy-v1.1.0-Candidate-R2.2.3.digest.txt'
CROSS=ROOT/'crosswalk/DAG-to-Policy-Artifact-Contract-Crosswalk.json'
GRAPH=ROOT/'crosswalk/r7-bootstrap-dependency-graph-v2.json'
NEG=ROOT/'tests/negative-test-specification.json'

def strict_load(path):
    def pairs(items):
        out={}
        for k,v in items:
            if k in out: raise ValueError(f'duplicate JSON key: {k}')
            out[k]=v
        return out
    raw=path.read_bytes()
    if raw.startswith(b'\xef\xbb\xbf'): raise ValueError(f'UTF-8 BOM forbidden: {path}')
    return json.loads(raw.decode('utf-8','strict'),object_pairs_hook=pairs)

def walk_profile(v,path='$'):
    if isinstance(v,dict):
        for k,x in v.items():
            if not k.isascii() or any(ord(c)<32 or ord(c)>126 for c in k): raise ValueError(f'non-ASCII key {path}.{k}')
            walk_profile(x,path+'.'+k)
    elif isinstance(v,list):
        for i,x in enumerate(v): walk_profile(x,f'{path}[{i}]')
    elif isinstance(v,str):
        if not v.isascii() or any(ord(c)<32 or ord(c)>126 for c in v): raise ValueError(f'non-ASCII string {path}')
    elif v is None or isinstance(v,bool): return
    else: raise ValueError(f'unsupported numeric/value node at {path}')

def expected_edges(policy):
    return {(src,dst) for dst,srcs in policy['artifact_contracts']['required_dependencies'].items() for src in srcs}

def topo_sort(nodes,edges):
    indeg={n:0 for n in nodes}; children={n:[] for n in nodes}
    for a,b in edges:
        if a not in indeg or b not in indeg: raise ValueError(f'unknown node in edge {a}->{b}')
        indeg[b]+=1; children[a].append(b)
    q=deque(n for n in nodes if indeg[n]==0); out=[]
    while q:
        n=q.popleft(); out.append(n)
        for ch in children[n]:
            indeg[ch]-=1
            if indeg[ch]==0:q.append(ch)
    if len(out)!=len(nodes): raise ValueError('cycle in DAG')
    return out

def validate():
    p=strict_load(POLICY); cross=strict_load(CROSS); graph=strict_load(GRAPH); neg=strict_load(NEG)
    walk_profile(p)
    assert p['policy_id']=='STAGENT-R7-BOOTSTRAP-POLICY' and p['policy_version']=='1.1.0'
    assert p['document_schema_version']=='2' and p['predicate_schema']['schema_version']=='2'
    assert p['canonicalization_and_digests']['policy_digest_domain']=='STAGENT-R7-BOOTSTRAP-POLICY-V1.1.0'
    assert p['canonicalization_and_digests']['policy_digest_domain'] in p['canonicalization_and_digests']['digest_formula']
    assert 'policy_status' not in p
    canonical=json.dumps(p,sort_keys=True,separators=(',',':'),ensure_ascii=True).encode()
    assert canonical==CANON.read_bytes()
    dom=p['canonicalization_and_digests']['policy_digest_domain'].encode('ascii')
    digest=hashlib.sha256(dom+b'\x00'+canonical).hexdigest()
    text=DIGEST.read_text(encoding='ascii')
    assert re.search(r'^Domain-separated Policy digest: '+digest+r'$',text,re.M)
    assert re.search(r'^Canonical file SHA-256: '+hashlib.sha256(canonical).hexdigest()+r'$',text,re.M)
    assert re.search(r'^Candidate: R2\.2\.3$',text,re.M)
    edges=expected_edges(p); cedges={(e['from'],e['to']) for e in cross['edges']}
    gedges={(src,dst) for dst,srcs in graph['dependencies'].items() for src in srcs}
    assert len(edges)==64 and edges==cedges==gedges
    assert graph['version']=='2' and len(graph['nodes'])==19
    forbidden={tuple(e) for e in p['artifact_contracts']['forbidden_dependencies']}
    assert len(forbidden)==3 and forbidden=={tuple(e) for e in graph['forbidden_dependencies']}
    topo=topo_sort(graph['nodes'],edges)
    assert cross['candidate']=='Policy v1.1.0 Candidate R2.2.3'
    assert cross['candidate_policy_digest']==digest
    assert cross['candidate_policy_canonical_sha256']==hashlib.sha256(canonical).hexdigest()
    assert cross['field_contract_revision']=='CONSUMER_SCHEMA_ALIGNED_R2_2_3'
    policy_edges={e['edge_id']:e for e in p['artifact_contracts']['edge_contracts']}
    cross_edges={e['edge_id']:e for e in cross['edges']}
    assert policy_edges==cross_edges, 'Policy edge contracts and Crosswalk records differ'
    ids=[x['test_id'] for x in neg['test_cases']]
    assert len(ids)==len(set(ids))==int(neg['total_cases'])
    assert len([x for x in neg['test_cases'] if x['category']=='REQUIRED_EDGE_REMOVAL'])==64
    assert len([x for x in neg['test_cases'] if x['category']=='FORBIDDEN'])==3
    for tid in [f'NEG-BPR-{i:03d}' for i in range(1,6)]+[f'NEG-ANCHOR-{i:03d}' for i in (9,10)]+[f'NEG-REGISTRY-{i:03d}' for i in range(13,20)]: assert tid in ids
    # Schema inventory, meta-schema and local references.
    schema_files=list((ROOT/'schemas').glob('*.schema.json'))
    schemas={x.name:strict_load(x) for x in schema_files}
    for name,s in schemas.items(): Draft202012Validator.check_schema(s)
    # Key fail-closed contract assertions.
    for fn in ['bpr-pre20.schema.json','bpr-final.schema.json']:
        assert schemas[fn]['$defs']['predicate_result']['properties']['status']=={'const':'PASS'}
        assert 'claim_binding' in schemas[fn]['$defs']['predicate_result']['required']
    anchor=schemas['anchor-receipt-verification.schema.json']
    for f in ['independent_retrieval','retrieval_channel_ref','provider_administrative_domain','source_repository_administrative_domain']: assert f in anchor['required']
    registry=schemas['policy-registry-event.schema.json']
    assert any('if' in x and 'stream_sequence' in x['if'].get('properties',{}) for x in registry['allOf'])
    assert len(registry['allOf'])>=11
    assert set(p['registry_protocol']['event_source_requirements'])=={
        'POLICY_CANDIDATE_REGISTERED','POLICY_ADOPTION_RECORDED','POLICY_ACTIVATED','POLICY_SUSPENDED',
        'POLICY_REVOKED','POLICY_SUPERSEDED','STREAM_FORK_DETECTED','STREAM_FORK_RECOVERY_PROPOSED','STREAM_FORK_RECOVERY_ACCEPTED'}
    assert (ROOT/'tools/validate_bpr_aggregate.py').exists()
    assert (ROOT/'tools/validate_anchor_receipt.py').exists()
    assert (ROOT/'tools/validate_terminal_transition_intent.py').exists()
    assert (ROOT/'tools/validate_fork_recovery.py').exists()
    terminal=schemas['terminal-transition-intent.schema.json']
    assert {'contains_placeholders','prohibited_refs','scope_review_result_ref','included_predicate_range'} <= set(terminal['required'])
    assert terminal['properties']['contains_placeholders']=={'const':False}
    fork=schemas['fork-recovery.schema.json']
    assert {'no_silent_tip_selection','history_rewritten'} <= set(fork['required'])
    assert fork['properties']['no_silent_tip_selection']=={'const':True}
    assert fork['properties']['history_rewritten']=={'const':False}
    snapshot=schemas['policy-registry-record.schema.json']
    assert 'authority_source' in snapshot['required'] and snapshot['properties']['authority_source']=={'const':False}
    assert {f'NEG-BP20-{i:03d}' for i in range(10,17)} <= set(ids)
    assert {f'NEG-REGISTRY-{i:03d}' for i in range(20,27)} <= set(ids)
    matrix=strict_load(ROOT/'schemas/schema-version-matrix.json')
    assert 'R2.2.3' in matrix['candidate_revision_note']
    # Crosswalk contract validation is a separate deterministic validator.
    contract_run=subprocess.run([sys.executable,str(ROOT/'tools/validate_crosswalk_schema_contracts.py')],cwd=ROOT,check=False,capture_output=True,text=True)
    if contract_run.returncode: raise AssertionError(f'Crosswalk contract validator failed: {contract_run.stderr}')
    contract=strict_load(ROOT/'audits/crosswalk-schema-contract-validation.json')
    assert contract['candidate_revision']=='R2.2.3' and contract['result']=='PASS'
    assert contract['crosswalk_edge_count']==64 and contract['consumer_field_assertion_count']==143
    # Required prior snapshots remain byte-identical and addressable.
    prior=ROOT/'preservation/candidate-r2.1/Stagent_R7_Policy_v1.1.0_Candidate_R2.1.zip'
    prior_sha=hashlib.sha256(prior.read_bytes()).hexdigest()
    side=(ROOT/'preservation/candidate-r2.1/SHA256SUMS.txt').read_text().split()[0]
    assert prior_sha==side
    result={'candidate':'R2.2.3','policy_version':'1.1.0','schema_pair':'2/2','policy_digest':digest,
        'canonical_bytes':len(canonical),'graph_nodes':len(graph['nodes']),'graph_edges':len(edges),'forbidden_edges':len(forbidden),
        'topological_order':topo,'schema_documents':len(schemas),'crosswalk_paths':contract['consumer_field_assertion_count'],
        'negative_test_cases':len(ids),'preserved_r2_1_zip_sha256':prior_sha,
        'result':'PASS_LOCAL_STRUCTURAL_GATES_ONLY'}
    print(json.dumps(result,indent=2)); return result
if __name__=='__main__': validate()
