#!/usr/bin/env python3
"""Validate Candidate R2.2.3 Crosswalk-to-consumer-Schema field contracts.

Checks exact edge coverage, consumer schema assignment, property path resolution,
requiredness at every object level, and basic type/format contracts. This is a
local normative-package validator; it does not contact external services.
"""
from __future__ import annotations
import json, hashlib, re, sys
from pathlib import Path
from collections import Counter

ROOT=Path(__file__).resolve().parents[1]
POLICY_PATH=ROOT/'policy/Policy-v1.1.0-Candidate-R2.2.3.json'
CROSS_PATH=ROOT/'crosswalk/DAG-to-Policy-Artifact-Contract-Crosswalk.json'
SCHEMA_DIR=ROOT/'schemas'
OUT=ROOT/'audits/crosswalk-schema-contract-validation.json'

CONSUMER_SCHEMAS={
 'Canonical Project Governance Scope Manifest':'project-scope-manifest.schema.json',
 'GitHub Account-Control Verification Attestation':'account-control-verification-attestation.schema.json',
 'Signing-Credential-to-Identity Binding Attestation':'signing-key-binding-attestation.schema.json',
 'Pre-Signing Evidence Manifest':'e0-pre-signing-evidence-manifest.schema.json',
 'Founder Genesis Declaration':'founder-genesis-declaration.schema.json',
 'Detached Genesis Declaration Signature':'detached-declaration-signature.schema.json',
 'Independent Witness Attestation and Conflict Disclosure':'witness-attestation.schema.json',
 'Post-Signing Evidence Manifest':'e1-post-signing-evidence-manifest.schema.json',
 'Initial Genesis Anchor Payload':'initial-anchor-payload.schema.json',
 'Initial Genesis Anchor Receipt Verification Event':'anchor-receipt-verification.schema.json',
 'Bootstrap Predicate Report for BP-01 through BP-19':'bpr-pre20.schema.json',
 'Terminal Transition Intent':'terminal-transition-intent.schema.json',
 'BP-20 Predicate Result':'bp20-result.schema.json',
 'Final Bootstrap Predicate Report for BP-01 through BP-20':'bpr-final.schema.json',
 'Final Establishment Anchor Payload':'final-anchor-payload.schema.json',
 'Final Establishment Anchor Receipt Verification Event':'anchor-receipt-verification.schema.json',
 'Terminal State Recognition Event':'state-recognition.schema.json',
}
PRODUCER_SCHEMAS={
 'P':['policy/Policy-v1.1.0-Candidate-R2.2.3.json'],
 'S':['schemas/project-scope-manifest.schema.json'],
 'IDV':['schemas/identity-verification-attestation.schema.json'],
 'ACCTV':['schemas/account-control-verification-attestation.schema.json'],
 'KEYBIND':['schemas/signing-key-binding-attestation.schema.json'],
 'E0':['schemas/e0-pre-signing-evidence-manifest.schema.json'],
 'D':['schemas/founder-genesis-declaration.schema.json'],
 'SIG':['schemas/detached-declaration-signature.schema.json'],
 'WITNESS':['schemas/witness-attestation.schema.json','schemas/witness-conflict-disclosure.schema.json'],
 'E1':['schemas/e1-post-signing-evidence-manifest.schema.json'],
 'IA_PAYLOAD':['schemas/initial-anchor-payload.schema.json'],
 'IA_RECEIPT_VERIFIED':['schemas/anchor-receipt-verification.schema.json'],
 'BPR_PRE20':['schemas/bpr-pre20.schema.json'],
 'T':['schemas/terminal-transition-intent.schema.json'],
 'BP20_RESULT':['schemas/bp20-result.schema.json'],
 'BPR_FINAL':['schemas/bpr-final.schema.json'],
 'FA_PAYLOAD':['schemas/final-anchor-payload.schema.json'],
 'FA_RECEIPT_VERIFIED':['schemas/anchor-receipt-verification.schema.json'],
 'STATE_RECOGNITION':['schemas/state-recognition.schema.json'],
}

def strict_load(path):
    def pairs(ps):
        out={}
        for k,v in ps:
            if k in out: raise ValueError(f'duplicate JSON key {k!r} in {path}')
            out[k]=v
        return out
    return json.loads(path.read_text(encoding='utf-8'),object_pairs_hook=pairs)

schemas={p.name:strict_load(p) for p in SCHEMA_DIR.glob('*.schema.json')}

def resolve_ref(s, base_file):
    if not isinstance(s,dict) or "$ref" not in s: return s, base_file
    ref=s["$ref"]
    if "#" not in ref: return None, base_file
    file,frag=ref.split("#",1)
    target_file=file if file else base_file
    base=schemas.get(target_file)
    if base is None: return None, target_file
    cur=base
    for token in (frag.strip("/").split("/") if frag else []):
        token=token.replace("~1","/").replace("~0","~")
        if token=="$defs": cur=cur.get("$defs",{})
        else: cur=cur.get(token,{}) if isinstance(cur,dict) else {}
    return cur, target_file

def resolve_path(schema_file,path):
    current=schemas[schema_file]; base_file=schema_file; traversed=[]; steps=[]
    segments=path.split(".")
    for seg in segments:
        current,base_file=resolve_ref(current,base_file)
        if not isinstance(current,dict): return None,steps,None,f"unresolved reference before {seg}"
        props=current.get("properties",{})
        if seg not in props: return None,steps,None,f"missing property {seg} under {current.get('title','object')}"
        required=current.get("required",[])
        steps.append({"object_path":".".join(traversed) or "$","property":seg,"required":seg in required})
        current=props[seg]; traversed.append(seg)
    leaf, leaf_base=resolve_ref(current,base_file)
    return leaf,steps,leaf_base,None

def is_digest_schema(s):
    return isinstance(s,dict) and s.get("type")=="string" and s.get("pattern")=="^[0-9a-f]{64}$"

def type_check(path,s):
    leaf, base_file=s
    if not isinstance(leaf,dict): return 'UNRESOLVED'
    last=path.split('.')[-1]
    if last=='digest' or last.endswith('_sha256') or last.endswith('_digest'):
        return 'PASS' if is_digest_schema(leaf) else 'FAIL_EXPECTED_SHA256'
    if last.endswith('_at') or last in {'authenticated_anchor_timestamp'}:
        good=(leaf.get('type')=='string' and leaf.get('format')=='date-time') or leaf.get('$ref')=='common.schema.json#/$defs/timestamp'
        return 'PASS' if good else 'FAIL_EXPECTED_TIMESTAMP'
    if last in {'github_numeric_user_id','observed_actor_numeric_id'}:
        return 'PASS' if leaf.get('type')=='string' and leaf.get('pattern')=='^(0|[1-9][0-9]*)$' else 'FAIL_EXPECTED_CANONICAL_DECIMAL_STRING'
    if last in {'policy_version','document_schema_version','predicate_schema_version','scope_manifest_version','e0_manifest_version','declaration_version'}:
        return 'PASS' if leaf.get('type')=='string' or isinstance(leaf.get('const'),str) else 'FAIL_EXPECTED_STRING_VERSION'
    return 'PRESENT'

policy=strict_load(POLICY_PATH)
cross=strict_load(CROSS_PATH)
errors=[]; rows=[]
if len(cross.get('edges',[]))!=64: errors.append('Crosswalk must contain exactly 64 edges')
if len({e['edge_id'] for e in cross['edges']})!=64: errors.append('Crosswalk edge IDs must be unique')
policy_edges={e['edge_id']:e for e in policy['artifact_contracts']['edge_contracts']}
if set(policy_edges)!={e['edge_id'] for e in cross['edges']}: errors.append('Policy edge IDs and Crosswalk edge IDs differ')
for edge in cross['edges']:
    eid=edge['edge_id']; consumer=edge['consumer_artifact']; schema_file=CONSUMER_SCHEMAS.get(consumer)
    if not schema_file:
        errors.append(f'{eid}: no consumer schema mapping for {consumer}')
        continue
    schema=schemas.get(schema_file)
    if schema is None:
        errors.append(f'{eid}: schema file missing {schema_file}')
        continue
    prod_files=PRODUCER_SCHEMAS.get(edge['from'],[])
    if not prod_files: errors.append(f'{eid}: no producer schema mapping for {edge["from"]}')
    policy_edge=policy_edges.get(eid,{})
    if policy_edge.get('consumer_required_fields')!=edge['consumer_required_fields']:
        errors.append(f'{eid}: Policy and Crosswalk field-path lists differ')
    fields=[]
    for path in edge['consumer_required_fields']:
        leaf,steps,leaf_base,err=resolve_path(schema_file,path)
        required_ok=bool(steps) and all(x['required'] for x in steps)
        type_result=type_check(path,(leaf,leaf_base)) if not err else 'NOT_CHECKED'
        row={'edge_id':eid,'from':edge['from'],'to':edge['to'],'consumer_schema':schema_file,'field_path':path,
             'path_result':'MISSING' if err else 'PRESENT','required_result':'PASS' if required_ok else 'NOT_REQUIRED_OR_MISSING',
             'type_result':type_result,'resolution_error':err,'steps':steps}
        rows.append(row); fields.append(row)
        if err: errors.append(f'{eid} {path}: {err}')
        elif not required_ok: errors.append(f'{eid} {path}: not required at every object level')
        elif type_result.startswith('FAIL'): errors.append(f'{eid} {path}: {type_result}')
    # Consumer schema must be explicitly listed in policy record catalog.
    if schema_file not in policy.get('record_schema_catalog',{}).get('schemas',[]):
        errors.append(f'{eid}: consumer schema {schema_file} absent from Policy schema catalog')
    expected_schema_contract=('schemas/witness-attestation.schema.json;schemas/witness-conflict-disclosure.schema.json' if consumer=='Independent Witness Attestation and Conflict Disclosure' else 'schemas/' + schema_file)
    if edge.get('consumer_schema_file') != expected_schema_contract:
        errors.append(f'{eid}: Crosswalk consumer_schema_file does not match canonical mapping')
    if edge.get('producer_schema_files') != PRODUCER_SCHEMAS.get(edge['from']):
        errors.append(f'{eid}: Crosswalk producer_schema_files do not match canonical mapping')
    binding=edge.get('producer_binding_contract')
    if not isinstance(binding,dict):
        errors.append(f'{eid}: producer_binding_contract missing')
    else:
        bind_path=binding.get('consumer_digest_field_path')
        if bind_path not in edge['consumer_required_fields']:
            errors.append(f'{eid}: digest binding path is not a declared consumer input')
        if not binding.get('producer_digest_field') or binding.get('comparison')!='EXACT_LOWERCASE_SHA256_EQUALITY':
            errors.append(f'{eid}: producer digest binding semantics incomplete')
        source_kind=binding.get('producer_digest_source')
        if source_kind not in {'SCHEMA_REQUIRED_DIGEST_FIELD','POLICY_DOMAIN_SEPARATED_CANONICAL_BYTES','CANONICAL_BYTES_SHA256'}:
            errors.append(f'{eid}: unknown producer digest source kind {source_kind!r}')
        producer_schema_file=binding.get('producer_schema_file')
        if not producer_schema_file:
            errors.append(f'{eid}: producer_schema_file missing from digest binding')
        elif source_kind=='SCHEMA_REQUIRED_DIGEST_FIELD':
            ps=schemas.get(Path(producer_schema_file).name)
            field=binding.get('producer_digest_field')
            if ps is None or field not in ps.get('properties',{}) or field not in ps.get('required',[]):
                errors.append(f'{eid}: producer digest field {field!r} is not a required field of {producer_schema_file}')
            else:
                leaf=ps['properties'][field]
                if leaf.get('$ref')!='common.schema.json#/$defs/sha256' and leaf.get('pattern')!='^[0-9a-f]{64}$':
                    errors.append(f'{eid}: producer digest field {field!r} does not declare the canonical SHA-256 type')
            if binding.get('producer_field_is_computed') is not False:
                errors.append(f'{eid}: schema-sourced digest must set producer_field_is_computed=false')
            if producer_schema_file not in edge.get('producer_schema_files',[]):
                errors.append(f'{eid}: digest source schema is not listed in producer_schema_files')
        elif source_kind=='POLICY_DOMAIN_SEPARATED_CANONICAL_BYTES':
            if edge['from']!='P' or producer_schema_file!='policy/Policy-v1.1.0-Candidate-R2.2.3.json' or binding.get('producer_field_is_computed') is not True:
                errors.append(f'{eid}: Policy digest must be computed from exact Policy canonical bytes')
        elif source_kind=='CANONICAL_BYTES_SHA256':
            if binding.get('producer_field_is_computed') is not True or producer_schema_file not in edge.get('producer_schema_files',[]):
                errors.append(f'{eid}: canonical source digest must identify a producer schema and be marked computed')
        for extra in binding.get('additional_bindings',[]):
            if extra.get('consumer_digest_field_path') not in edge['consumer_required_fields']:
                errors.append(f'{eid}: additional producer binding path is not declared as input')
            extra_node=extra.get('producer_node')
            extra_schema=schemas.get(Path(extra.get('producer_schema_file','')).name)
            extra_field=extra.get('producer_digest_field')
            if extra_node not in PRODUCER_SCHEMAS or extra_schema is None or extra_field not in extra_schema.get('properties',{}) or extra_field not in extra_schema.get('required',[]):
                errors.append(f'{eid}: additional producer digest source is not schema-backed')
            elif extra['producer_schema_file'] not in PRODUCER_SCHEMAS.get(extra_node,[]):
                errors.append(f'{eid}: additional producer schema does not belong to declared producer node')
            if extra.get('producer_digest_source')!='SCHEMA_REQUIRED_DIGEST_FIELD' or extra.get('producer_field_is_computed') is not False:
                errors.append(f'{eid}: additional digest source semantics incomplete')
            expected_relation='DIRECT_PRODUCER_OUTPUT' if extra_node==edge['from'] else 'REFERENCED_COMPONENT_OF_PRODUCER_OUTPUT'
            if extra.get('producer_relation')!=expected_relation:
                errors.append(f'{eid}: additional producer relation must be {expected_relation}')
            if extra_schema is not None:
                extra_leaf=extra_schema.get('properties',{}).get(extra_field,{})
                if extra_leaf.get('$ref')!='common.schema.json#/$defs/sha256' and extra_leaf.get('pattern')!='^[0-9a-f]{64}$':
                    errors.append(f'{eid}: additional producer field {extra_field} is not typed as SHA-256')
        # The Policy edge contract and Crosswalk record must carry identical full edge metadata.
        if policy_edge != edge:
            errors.append(f'{eid}: Policy and Crosswalk edge contract records differ')

# The ACCTV output schema's challenge profile/domain must match the Policy's challenge digest domain.
acctv_schema=schemas.get('account-control-verification-attestation.schema.json',{})
expected_challenge_domain=policy.get('canonicalization_and_digests',{}).get('account_control_challenge_digest_domain')
for field in ('challenge_profile','challenge_digest_domain'):
    actual=acctv_schema.get('properties',{}).get(field,{}).get('const')
    if actual!=expected_challenge_domain:
        errors.append(f'ACCTV {field} const {actual!r} does not match Policy challenge domain {expected_challenge_domain!r}')

primary_binding_count=sum(1 for e in cross['edges'] if isinstance(e.get('producer_binding_contract'),dict))
additional_binding_count=sum(len(e.get('producer_binding_contract',{}).get('additional_bindings',[])) for e in cross['edges'])
binding_source_counts={}
for edge in cross['edges']:
    binding=edge.get('producer_binding_contract',{})
    source=binding.get('producer_digest_source')
    if source: binding_source_counts[source]=binding_source_counts.get(source,0)+1
    for extra in binding.get('additional_bindings',[]):
        source=extra.get('producer_digest_source')
        if source: binding_source_counts[source]=binding_source_counts.get(source,0)+1
report={
 'audit_id':'STAGENT-R7-CANDIDATE-R2_2-CROSSWALK-SCHEMA-CONTRACT-VALIDATION',
 'candidate_revision':'R2.2.3','policy_id':policy['policy_id'],'policy_version':policy['policy_version'],
 'document_schema_version':policy['document_schema_version'],'predicate_schema_version':policy['predicate_schema_version'],
 'crosswalk_edge_count':len(cross.get('edges',[])),
 'consumer_field_assertion_count':len(rows),
 'producer_binding_contract_count':primary_binding_count,
 'additional_producer_binding_count':additional_binding_count,
 'total_producer_digest_bindings':primary_binding_count+additional_binding_count,
 'producer_digest_source_counts':binding_source_counts,
 'producer_digest_source_contracts_checked':True,
 'policy_crosswalk_edge_records_identical':not any('Policy and Crosswalk edge contract records differ' in e for e in errors),
 'acctv_challenge_profile_matches_policy':not any('ACCTV ' in e for e in errors),
 'paths_present':sum(r['path_result']=='PRESENT' for r in rows),
 'required_paths_pass':sum(r['required_result']=='PASS' for r in rows),
 'type_contracts_pass':sum(r['type_result'] in {'PASS','PRESENT'} for r in rows),
 'producer_schema_bindings':{k:v for k,v in PRODUCER_SCHEMAS.items()},
 'consumer_schema_bindings':CONSUMER_SCHEMAS,
 'errors':errors,'field_results':rows,
 'source_digests':{
  'policy_json_sha256':hashlib.sha256(POLICY_PATH.read_bytes()).hexdigest(),
  'crosswalk_json_sha256':hashlib.sha256(CROSS_PATH.read_bytes()).hexdigest(),
  'schema_file_sha256':{name:hashlib.sha256((SCHEMA_DIR/name).read_bytes()).hexdigest() for name in policy['record_schema_catalog']['schemas'] if (SCHEMA_DIR/name).exists()},
 },
 'result':'PASS' if not errors else 'BLOCKED_ON_FIELD_CONTRACT_ERRORS',
 'limitations':['Path/requiredness/type checking is static contract validation. Producer-consumer value equality is additionally tested by the new binding-instance test module; live upstream identities and external evidence remain outside this local package.']
}
OUT=ROOT/'audits/crosswalk-schema-contract-validation.json'
OUT.write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
print(json.dumps({k:report[k] for k in ['candidate_revision','crosswalk_edge_count','consumer_field_assertion_count','paths_present','required_paths_pass','type_contracts_pass','result']},indent=2))
if errors:
    print('\n'.join(errors[:100])); sys.exit(1)
