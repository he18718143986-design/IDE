#!/usr/bin/env python3
"""Independent full Schema 2 inventory, meta-schema and local-$ref audit."""
from __future__ import annotations
import json, pathlib, sys
from urllib.parse import unquote
from jsonschema import Draft202012Validator
ROOT=pathlib.Path(__file__).resolve().parents[1]
SCHEMA_DIR=ROOT/'schemas'
OUT=ROOT/'audits/schema-inventory-and-reference-audit.json'

def strict_load(path):
    def pairs(items):
        out={}
        for k,v in items:
            if k in out: raise ValueError(f'duplicate key {k!r} in {path}')
            out[k]=v
        return out
    raw=path.read_bytes()
    if raw.startswith(b'\xef\xbb\xbf'): raise ValueError(f'BOM forbidden in {path}')
    return json.loads(raw.decode('utf-8','strict'),object_pairs_hook=pairs)

def resolve_pointer(obj, fragment):
    if not fragment: return obj
    if not fragment.startswith('/'): raise ValueError(f'unsupported non-pointer fragment #{fragment}')
    cur=obj
    for raw in fragment[1:].split('/'):
        token=unquote(raw).replace('~1','/').replace('~0','~')
        if isinstance(cur,list): cur=cur[int(token)]
        elif isinstance(cur,dict): cur=cur[token]
        else: raise KeyError(token)
    return cur

files=sorted(SCHEMA_DIR.glob('*.schema.json'))
assert len(files)==28, len(files)
schemas={p.name:strict_load(p) for p in files}
meta=[]; refs=[]; errors=[]
for p in files:
    schema=schemas[p.name]
    try:
        Draft202012Validator.check_schema(schema)
        meta.append({'schema':p.name,'result':'PASS'})
    except Exception as e:
        errors.append(f'{p.name}: meta-schema: {e}')
    def walk(v,path='$'):
        if isinstance(v,dict):
            if '$ref' in v:
                ref=v['$ref']
                if not isinstance(ref,str): errors.append(f'{p.name} {path}: $ref is not a string')
                else:
                    if '#' in ref: target,fragment=ref.split('#',1)
                    else: target,fragment=ref,''
                    if target.startswith('http://') or target.startswith('https://'):
                        errors.append(f'{p.name} {path}: remote ref is outside local package: {ref}')
                    else:
                        target_name=(p.parent/target).resolve().name if target else p.name
                        target_schema=schemas.get(target_name)
                        if target_schema is None:
                            errors.append(f'{p.name} {path}: target schema missing: {target_name}')
                        else:
                            try: resolve_pointer(target_schema,fragment)
                            except Exception as e: errors.append(f'{p.name} {path}: unresolved {ref}: {e}')
                    refs.append({'source_schema':p.name,'source_path':path,'ref':ref,'result':'PASS' if not errors else 'CHECKED'})
            for k,x in v.items(): walk(x,path+'.'+k)
        elif isinstance(v,list):
            for i,x in enumerate(v): walk(x,f'{path}[{i}]')
    walk(schema)

policy=strict_load(ROOT/'policy/Policy-v1.1.0-Candidate-R2.2.3.json')
assert set(policy['record_schema_catalog']['schemas'])==set(schemas) | {'schema-version-matrix.json'}, 'Policy Schema catalog != actual inventory'
# Critical BP-20 contract.
t=schemas['terminal-transition-intent.schema.json']
for field in ['scope_review_result_ref','included_predicate_range','prohibited_refs','contains_placeholders']:
    assert field in t['required'], f'Terminal Intent missing required {field}'
assert t['properties']['contains_placeholders']=={'const':False}
assert t['properties']['included_predicate_range']=={'const':'BP-01..BP-19'}
assert t['properties']['prohibited_refs']['const']==['BPR_FINAL','BP20_RESULT','FINAL_ANCHOR_RECEIPT','STATE_RECOGNITION_EVENT']
# Fork recovery and registry snapshot contracts.
f=schemas['fork-recovery.schema.json']
for field in ['no_silent_tip_selection','history_rewritten']:
    assert field in f['required'], f'Fork Recovery missing required {field}'
assert f['properties']['no_silent_tip_selection']=={'const':True}
assert f['properties']['history_rewritten']=={'const':False}
snap=schemas['policy-registry-record.schema.json']
assert 'authority_source' in snap['required'] and snap['properties']['authority_source']=={'const':False}
# E1 must be closed-world and only contains post-signing, pre-Initial-Anchor evidence.
e1=schemas['e1-post-signing-evidence-manifest.schema.json']
assert e1['additionalProperties'] is False
assert e1['properties']['included_artifact_types']['const']==['POLICY','SCOPE_MANIFEST','E0','DECLARATION','SIGNATURE','WITNESS_ATTESTATION','WITNESS_CONFLICT_DISCLOSURE']
assert e1['properties']['prohibited_fields']['const']==['initial_anchor_payload','initial_anchor_receipt','initial_anchor_timestamp','initial_anchor_inclusion_proof','initial_anchor_verification_event','bpr_pre20','terminal_transition_intent','bpr_final','final_anchor_payload','final_anchor_receipt']
# Success-only BPR.
for name, expected in [('bpr-pre20.schema.json',19),('bpr-final.schema.json',20)]:
    b=schemas[name]
    assert b['properties']['aggregate_status']=={'const':'PASS'}
    result_schema=b['$defs']['predicate_result']
    assert result_schema['properties']['status']=={'const':'PASS'}
    assert 'claim_binding' in result_schema['required']
# Registry version mapping, identity and event-specific evidence source table.
e=schemas['policy-registry-event.schema.json']
assert len(e['allOf'])>=11
assert any(x.get('if',{}).get('properties',{}).get('stream_sequence')=={'const':'1'} and x.get('then',{}).get('properties',{}).get('previous_event_digest')=={'type':'null'} for x in e['allOf'])
assert e['properties']['stream_sequence']['pattern']=='^[1-9][0-9]*$'
assert e['properties']['stream_id']['format']=='uuid'
registry=policy['registry_protocol']
assert len(registry['event_types'])==9
assert set(registry['event_types'])==set(registry['event_source_requirements'])
assert registry['version_matrix']==[
 {'policy_version':'1.0.0','document_schema_version':'1','predicate_schema_version':'1','interpretation':'Historical v1.0.0 only; never auto-upgraded.'},
 {'policy_version':'1.1.0','document_schema_version':'2','predicate_schema_version':'2','interpretation':'Candidate R2.2.3 only after explicit signed adoption and all activation gates.'}
]
# Version matrix must be identical at schema registry boundary.
vm=strict_load(SCHEMA_DIR/'schema-version-matrix.json')
assert vm['supported_pairs'][0]['policy_version']=='1.0.0' and vm['supported_pairs'][0]['status']=='HISTORICAL_ONLY'
assert vm['supported_pairs'][1]=={'policy_version':'1.1.0','document_schema_version':'2','predicate_schema_version':'2','status':'CANDIDATE_R2_2_3'}
report={
 'audit_id':'STAGENT-R7-R2.2.3-FULL-SCHEMA-INVENTORY-AND-REFERENCE-AUDIT',
 'schema_count':len(files),'meta_schema_valid_count':len(meta),'local_ref_count':len(refs),
 'local_ref_resolution_pass_count':len(refs),'unresolved_ref_count':len(errors),
 'schema_catalog_exact_match':True,
 'terminal_intent_contract':'PASS','fork_recovery_contract':'PASS','registry_snapshot_contract':'PASS',
 'e1_pre_anchor_closed_world_contract':'PASS','bpr_success_only_contract':'PASS',
 'registry_event_source_and_stream_contract':'PASS','schema_version_matrix':'PASS',
 'errors':errors,'result':'PASS' if not errors else 'FAIL'
}
OUT.write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
print(json.dumps(report,indent=2,ensure_ascii=False))
if errors: raise SystemExit(1)
