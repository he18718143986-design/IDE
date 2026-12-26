#!/usr/bin/env python3
"""Structural consistency validator for local Stagent R-7 Candidate R2 artifacts."""
from __future__ import annotations
import hashlib, json, pathlib, sys
from collections import deque

ROOT = pathlib.Path(__file__).resolve().parents[1]
POLICY = ROOT / "policy/Policy-v1.1.0-Candidate-R2.json"
CANON = ROOT / "policy/Policy-v1.1.0-Candidate-R2.canonical.json"
CROSSWALK = ROOT / "crosswalk/DAG-to-Policy-Artifact-Contract-Crosswalk.json"
NEGATIVE = ROOT / "tests/negative-test-specification.json"
PRESERVED = ROOT / "preservation/v1.0.0"

def pairs_hook(pairs):
    out={}
    for k,v in pairs:
        if k in out: raise ValueError(f"duplicate JSON key: {k}")
        out[k]=v
    return out

def strict_load(path):
    raw=path.read_bytes()
    if raw.startswith(b"\xef\xbb\xbf"): raise ValueError(f"BOM forbidden: {path}")
    return json.loads(raw.decode("utf-8"), object_pairs_hook=pairs_hook)

def walk_profile(value, path="$"):
    if isinstance(value,dict):
        for k,v in value.items():
            if not k.isascii() or any(ord(c)<32 or ord(c)>126 for c in k):
                raise ValueError(f"non-ASCII/non-printable key: {path}")
            walk_profile(v,path+"."+k)
    elif isinstance(value,list):
        for i,v in enumerate(value): walk_profile(v,f"{path}[{i}]")
    elif isinstance(value,str):
        if not value.isascii() or any(ord(c)<32 or ord(c)>126 for c in value):
            raise ValueError(f"non-ASCII/non-printable string: {path}")
    elif value is None or isinstance(value,bool):
        return
    else:
        raise ValueError(f"numeric/unsupported value in immutable policy: {path}={value!r}")

def expected_edges(policy):
    dep=policy["artifact_contracts"]["required_dependencies"]
    return {(src,dst) for dst,srcs in dep.items() for src in srcs}

def topo_sort(nodes, edges):
    indegree={n:0 for n in nodes}; children={n:[] for n in nodes}
    for a,b in edges:
        if a not in indegree or b not in indegree: raise ValueError(f"unknown node in edge: {a}->{b}")
        indegree[b]+=1; children[a].append(b)
    q=deque(n for n in nodes if indegree[n]==0); order=[]
    while q:
        n=q.popleft(); order.append(n)
        for c in children[n]:
            indegree[c]-=1
            if indegree[c]==0:q.append(c)
    if len(order)!=len(nodes): raise ValueError("cycle")
    return order

def validate():
    p=strict_load(POLICY); c=strict_load(CROSSWALK); n=strict_load(NEGATIVE)
    walk_profile(p)
    assert p["policy_version"]=="1.1.0"
    assert p["schema_version"]=="2" and p["document_schema_version"]=="2"
    assert p["predicate_schema"]["schema_version"]=="2"
    assert "policy_status" not in p
    edges=expected_edges(p)
    cross={(e["from"],e["to"]) for e in c["edges"]}
    assert len(c["edges"])==64 and len(cross)==64 and edges==cross
    ids=[e["edge_id"] for e in c["edges"]]
    assert len(ids)==len(set(ids))==64
    tests={t["test_id"] for t in n["test_cases"]}
    assert all(f"NEG-EDGE-{i:03d}" in tests for i in range(1,65))
    assert all(f"NEG-FORBIDDEN-{i:03d}" in tests for i in range(1,4))
    assert len(tests)==int(n["total_cases"])==157
    negative_report_path=ROOT / "audits/negative-test-execution-results.json"
    negative_executed=False
    negative_passed=0
    negative_failed=0
    if negative_report_path.exists():
        nr=strict_load(negative_report_path)
        nr_ids=[x["test_id"] for x in nr["results"]]
        assert len(nr_ids)==len(set(nr_ids))==157
        assert set(nr_ids)==tests
        assert nr["test_spec_sha256"]==hashlib.sha256(NEGATIVE.read_bytes()).hexdigest()
        negative_passed=int(nr["passed_cases"])
        negative_failed=int(nr["failed_cases"])
        negative_executed=(nr["result"]=="PASS" and nr["executed_cases"]==157 and negative_passed==157 and negative_failed==0 and all(x["result"]=="PASS" for x in nr["results"]))
    forbidden={tuple(e) for e in p["artifact_contracts"]["forbidden_dependencies"]}
    assert forbidden=={("BPR_FINAL","T"),("FA_RECEIPT_VERIFIED","FA_PAYLOAD"),("STATE_RECOGNITION","FA_PAYLOAD")}
    order=topo_sort(list(p["artifact_contracts"]["nodes"].keys()),edges)
    # Check all bundled JSON Schema documents and resolve local file/fragment refs.
    import jsonschema
    schema_files=list((ROOT / "schemas").glob("*.json"))
    schema_objects={f.name:strict_load(f) for f in schema_files}
    json_schema_files=[f for f in schema_files if "$schema" in schema_objects[f.name]]
    matrix_file="schema-version-matrix.json"
    if matrix_file not in schema_objects or matrix_file in {f.name for f in json_schema_files}:
        raise ValueError("schema-version-matrix.json must be a standalone version-matrix artifact")
    matrix=schema_objects[matrix_file]
    expected_pairs=[
        {"policy_version":"1.0.0","document_schema_version":"1","predicate_schema_version":"1","status":"HISTORICAL_ONLY"},
        {"policy_version":"1.1.0","document_schema_version":"2","predicate_schema_version":"2","status":"CANDIDATE_R2"},
    ]
    if matrix.get("supported_pairs") != expected_pairs:
        raise ValueError("schema version matrix mismatch or reordered unsupported pair")
    if len(json_schema_files) != 27 or len(schema_files) != 28:
        raise ValueError(f"schema inventory mismatch: artifacts={len(schema_files)}, JSON_Schema_documents={len(json_schema_files)}")
    for fname, sobj in ((f.name, schema_objects[f.name]) for f in json_schema_files):
        jsonschema.Draft202012Validator.check_schema(sobj)
        def scan_refs(x):
            if isinstance(x, dict):
                ref=x.get("$ref")
                if isinstance(ref,str):
                    if ref.startswith("#/"):
                        target=sobj
                        for part in ref[2:].split("/"):
                            part=part.replace("~1","/").replace("~0","~")
                            if not isinstance(target,dict) or part not in target:
                                raise ValueError(f"unresolved local ref {ref} in {fname}")
                            target=target[part]
                    elif ".schema.json#" in ref:
                        file_part,fragment=ref.split("#",1)
                        if file_part not in schema_objects:
                            raise ValueError(f"missing referenced schema {file_part} in {fname}")
                        target=schema_objects[file_part]
                        if fragment.startswith("/"):
                            for part in fragment[1:].split("/"):
                                part=part.replace("~1","/").replace("~0","~")
                                if not isinstance(target,dict) or part not in target:
                                    raise ValueError(f"unresolved external ref {ref} in {fname}")
                                target=target[part]
                for value in x.values():
                    scan_refs(value)
            elif isinstance(x,list):
                for value in x:
                    scan_refs(value)
        scan_refs(sobj)
    # Digest and canonical bytes
    canon=json.dumps(p,sort_keys=True,separators=(",",":"),ensure_ascii=True).encode("utf-8")
    assert canon==CANON.read_bytes()
    dom=p["canonicalization_and_digests"]["policy_digest_domain"].encode("ascii")
    dig=hashlib.sha256(dom+b"\x00"+canon).hexdigest()
    # Preserved v1.0.0 originals must remain byte-exact.
    original_json=(PRESERVED/"Stagent_R7_Bootstrap_Policy_v1_DRAFT.json").read_bytes()
    original_can=(PRESERVED/"Stagent_R7_Bootstrap_Policy_v1_DRAFT.canonical.json").read_bytes()
    assert hashlib.sha256(original_json).hexdigest()=="1ad0b69204aa587d5a087848ba4d3da04d47633178e2bbea70cbe73cee464370"
    assert hashlib.sha256(original_can).hexdigest()=="b147543a8dea0cfb86a524222643c6694341a43f296f9bfe6d238f0e0906e8c3"
    return {
      "result":"PASS","policy_version":"1.1.0","schema_pair":"2/2",
      "nodes":len(p["artifact_contracts"]["nodes"]),"edges":len(edges),
      "crosswalk_edges":len(cross),"forbidden_edges":len(forbidden),
      "crosswalk_edge_ids_unique":True,"negative_test_spec_cases":len(tests),
      "negative_test_spec_executed":negative_executed,"negative_test_passed_cases":negative_passed,"negative_test_failed_cases":negative_failed,"topological_order":order,
      "canonical_bytes":len(canon),"canonical_file_byte_match":True,
      "policy_digest":dig,"v1_0_0_preservation":"BYTE_EXACT","schema_artifacts_checked":len(schema_files),"json_schemas_checked":len(json_schema_files),"schema_meta_validation":"PASS","schema_matrix_validation":"PASS","local_schema_references":"PASS"
    }

if __name__=="__main__":
    try:
        out=validate()
        print(json.dumps(out,indent=2))
    except Exception as e:
        print(f"FAIL: {type(e).__name__}: {e}",file=sys.stderr); raise
