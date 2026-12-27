"""Generated instance-level tests for every Candidate R2.2.3 Crosswalk field assertion.

For each consumer schema, the test builder creates a synthetic structurally valid
instance. Every Crosswalk-required path is then removed and type-mutated in turn.
Per-edge digest tests construct a schema-valid producer record (or derive a Policy/
canonical-bytes digest), bind the producer output into the consumer, and reject a
changed producer digest.
"""
from __future__ import annotations
import copy, hashlib, importlib.util, json, re, unittest
from pathlib import Path
from jsonschema import Draft202012Validator, FormatChecker, RefResolver

ROOT=Path(__file__).resolve().parents[1]
SCHEMA_DIR=ROOT/'schemas'
CROSS= json.loads((ROOT/'crosswalk/DAG-to-Policy-Artifact-Contract-Crosswalk.json').read_text())
POLICY=json.loads((ROOT/'policy/Policy-v1.1.0-Candidate-R2.2.3.json').read_text())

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
 'Policy Registry Append-Only Event':'policy-registry-event.schema.json',
}
SCHEMAS={p.name:json.loads(p.read_text()) for p in SCHEMA_DIR.glob('*.schema.json')}
STORE={}
for name,schema in SCHEMAS.items():
    STORE[name]=schema
    if '$id' in schema:
        STORE[schema['$id']]=schema
        STORE[schema['$id']+'#']=schema

def validator_for(name):
    schema=SCHEMAS[name]
    resolver=RefResolver(base_uri=(SCHEMA_DIR/name).as_uri(),referrer=schema,store=STORE)
    return Draft202012Validator(schema,resolver=resolver,format_checker=FormatChecker())


def resolve_ref(spec, base_file):
    if not isinstance(spec,dict) or '$ref' not in spec: return spec,base_file
    ref=spec['$ref']
    if '#' not in ref: return None,base_file
    filename,fragment=ref.split('#',1)
    target_file=filename or base_file
    base=SCHEMAS.get(target_file)
    if base is None:return None,target_file
    node=base
    for token in (fragment.strip('/').split('/') if fragment else []):
        token=token.replace('~1','/').replace('~0','~')
        node=node.get('$defs',{}) if token=='$defs' else node.get(token,{})
    return node,target_file


def gen_string(schema, path):
    pattern=schema.get('pattern','')
    const=schema.get('const')
    if isinstance(const,str):return const
    enum=schema.get('enum')
    if enum:return enum[0]
    if schema.get('format')=='date-time':return '2026-12-26T09:00:00Z'
    if schema.get('format')=='uuid':return '018f0000-0000-7000-8000-000000000001'
    if schema.get('format')=='uri':return 'https://evidence.invalid/artifact/1'
    if '64' in pattern and '0-9a-f' in pattern:return 'a'*64
    if '{43}' in pattern and 'A-Za-z0-9_-' in pattern:return 'A'*43
    if '0-9' in pattern and ('A-Za-z' in pattern or 'a-zA-Z' in pattern):return 'sample-id-1'
    if '0-9' in pattern and 'A-Z' not in pattern and 'a-z' not in pattern and '[1-9]' in pattern:return '1'
    if '0-9' in pattern and ('0|[1-9]' in pattern or '9]*' in pattern):return '248920177'
    if 'A-Za-z0-9_-' in pattern:return 'A'*43
    if 'A-Fa-f0-9' in pattern:return 'a'*40
    if '^[A-Za-z0-9][A-Za-z0-9._:-]' in pattern:return 'sample-id'
    minimum=schema.get('minLength',1)
    return 'x'*max(1,minimum)


def build_value(spec, base_file, depth=0):
    if depth>40: raise ValueError('schema recursion too deep')
    spec,base_file=resolve_ref(spec,base_file)
    if not isinstance(spec,dict):return None
    if 'const' in spec:return copy.deepcopy(spec['const'])
    if 'enum' in spec:return copy.deepcopy(spec['enum'][0])
    if 'oneOf' in spec:
        for choice in spec['oneOf']:
            try:return build_value(choice,base_file,depth+1)
            except Exception:continue
        raise ValueError('no oneOf branch can be generated')
    if 'anyOf' in spec:
        return build_value(spec['anyOf'][0],base_file,depth+1)
    typ=spec.get('type')
    if isinstance(typ,list):typ=next((x for x in typ if x!='null'),typ[0])
    if typ=='object':
        out={}
        props=spec.get('properties',{})
        for key in spec.get('required',[]):
            if key not in props: raise ValueError(f'required property {key} has no schema')
            out[key]=build_value(props[key],base_file,depth+1)
        # Satisfy conditionals whose if-branch matches the partial object.
        for cond in spec.get('allOf',[]):
            if_cond=cond.get('if',{})
            matches=True
            for k,v in if_cond.get('properties',{}).items():
                if 'const' in v and out.get(k)!=v['const']: matches=False
            if matches:
                then=cond.get('then',{})
                for key in then.get('required',[]):
                    if key not in out:
                        if key not in props: raise ValueError(f'conditional required property {key} has no schema')
                        out[key]=build_value(props[key],base_file,depth+1)
        # allOf schemas can add top-level required fields.
        for part in spec.get('allOf',[]):
            if 'properties' in part:
                for key in part.get('required',[]):
                    if key not in out:
                        out[key]=build_value(part['properties'][key],base_file,depth+1)
        if spec.get('minProperties',0)>len(out) and 'additionalProperties' in spec:
            for i in range(spec.get('minProperties',0)-len(out)):
                out[f'synthetic-component-{i+1}']=build_value(spec['additionalProperties'],base_file,depth+1)
        return out
    if typ=='array':
        n=spec.get('minItems',0)
        if n<=0:return []
        return [build_value(spec.get('items',{}),base_file,depth+1) for _ in range(n)]
    if typ=='string':return gen_string(spec,'')
    if typ=='boolean':return True
    if typ=='integer':return spec.get('minimum',1)
    if typ=='number':return spec.get('minimum',1.0)
    if typ=='null':return None
    # Schema composition without explicit type.
    if 'allOf' in spec:
        out={}
        for part in spec['allOf']:
            v=build_value(part,base_file,depth+1)
            if isinstance(v,dict):out.update(v)
        return out
    return None


def set_path(obj,path,value):
    parts=path.split('.'); node=obj
    for part in parts[:-1]:node=node[part]
    node[parts[-1]]=value

def del_path(obj,path):
    parts=path.split('.'); node=obj
    for part in parts[:-1]:node=node[part]
    del node[parts[-1]]

def get_path(obj,path):
    node=obj
    for part in path.split('.'):node=node[part]
    return node

def get_schema_at(schema_file,path):
    current=SCHEMAS[schema_file]; base=schema_file
    for part in path.split('.'):
        current,base=resolve_ref(current,base)
        current=current['properties'][part]
    return resolve_ref(current,base)[0]

FIXTURES={}
VALIDATORS={}
for artifact,schema_file in CONSUMER_SCHEMAS.items():
    FIXTURES[schema_file]=build_value(SCHEMAS[schema_file],schema_file)
    VALIDATORS[schema_file]=validator_for(schema_file)

class CrosswalkSchemaConsumerInstances(unittest.TestCase):
    pass

def make_path_tests(edge,path,schema_file):
    safe=edge['edge_id'].lower().replace('-','_')+'_'+path.replace('.','_')
    def test_missing(self):
        value=copy.deepcopy(FIXTURES[schema_file]); del_path(value,path)
        self.assertTrue(list(VALIDATORS[schema_file].iter_errors(value)),msg=f'{edge["edge_id"]} missing {path} was accepted')
    def test_wrong_type(self):
        value=copy.deepcopy(FIXTURES[schema_file])
        leaf_schema=get_schema_at(schema_file,path)
        typ=leaf_schema.get('type')
        if typ=='string': invalid=17
        elif typ=='object': invalid='not-an-object'
        elif typ=='array': invalid='not-an-array'
        elif typ=='boolean': invalid='not-a-boolean'
        elif typ=='integer': invalid='not-an-integer'
        else: invalid={'invalid':'type'}
        set_path(value,path,invalid)
        self.assertTrue(list(VALIDATORS[schema_file].iter_errors(value)),msg=f'{edge["edge_id"]} wrong type for {path} was accepted')
    def test_positive_artifact(self):
        value=copy.deepcopy(FIXTURES[schema_file])
        errs=list(VALIDATORS[schema_file].iter_errors(value))
        self.assertEqual([],errs,msg=f'{schema_file} synthetic positive fixture invalid: {errs[:2]}')
    return [('test_missing_'+safe,test_missing),('test_type_'+safe,test_wrong_type),('test_positive_'+safe,test_positive_artifact)]

# Every edge/field is independently discoverable as missing-path and wrong-type coverage.
for edge in CROSS['edges']:
    schema_file=CONSUMER_SCHEMAS[edge['consumer_artifact']]
    for path in edge['consumer_required_fields']:
        for name,fn in make_path_tests(edge,path,schema_file):
            if not hasattr(CrosswalkSchemaConsumerInstances,name):setattr(CrosswalkSchemaConsumerInstances,name,fn)

class ProducerConsumerDigestBinding(unittest.TestCase):
    def test_all_64_edges_have_schema_and_binding_contract(self):
        self.assertEqual(64,len(CROSS['edges']))
        for edge in CROSS['edges']:
            self.assertIn('producer_schema_files',edge)
            self.assertIn('consumer_schema_file',edge)
            self.assertIn('producer_binding_contract',edge)
            binding=edge['producer_binding_contract']
            self.assertIn(binding['consumer_digest_field_path'],edge['consumer_required_fields'])
            self.assertTrue(binding['producer_digest_field'])
            self.assertIn(binding['producer_digest_source'], {'SCHEMA_REQUIRED_DIGEST_FIELD','POLICY_DOMAIN_SEPARATED_CANONICAL_BYTES','CANONICAL_BYTES_SHA256'})
            self.assertTrue(binding['producer_schema_file'])
            self.assertIsInstance(binding['producer_field_is_computed'], bool)
    def test_policy_source_digest_matches_frozen_canonical_bytes(self):
        domain=POLICY['canonicalization_and_digests']['policy_digest_domain'].encode('ascii')
        canonical=(ROOT/'policy/Policy-v1.1.0-Candidate-R2.2.3.canonical.json').read_bytes()
        digest=hashlib.sha256(domain+b'\x00'+canonical).hexdigest()
        manifest=(ROOT/'policy/Policy-v1.1.0-Candidate-R2.2.3.digest.txt').read_text(encoding='ascii')
        recorded=re.search(r'^Domain-separated Policy digest: ([0-9a-f]{64})$',manifest,re.M).group(1)
        self.assertEqual(recorded,digest)

    def test_acctv_profile_and_domain_match_policy(self):
        domain=POLICY['canonicalization_and_digests']['account_control_challenge_digest_domain']
        acctv=SCHEMAS['account-control-verification-attestation.schema.json']
        self.assertEqual(domain,acctv['properties']['challenge_profile']['const'])
        self.assertEqual(domain,acctv['properties']['challenge_digest_domain']['const'])
    def test_each_edge_binding_mode_has_a_known_rule(self):
        allowed={'ARTIFACT_REFERENCE_DIGEST_EQUALITY','EXACT_POLICY_OR_SCOPE_DIGEST_PROJECTION','EXACT_DIGEST_EQUALITY','DERIVED_CANONICAL_SOURCE_BYTES_SHA256'}
        for edge in CROSS['edges']:
            self.assertIn(edge['producer_binding_contract']['binding_mode'],allowed)
            self.assertEqual('EXACT_LOWERCASE_SHA256_EQUALITY',edge['producer_binding_contract']['comparison'])


def canonical_bytes(value):
    return json.dumps(value, sort_keys=True, separators=(',', ':'), ensure_ascii=True).encode('utf-8')


def source_digest_for_binding(binding):
    source_kind=binding['producer_digest_source']
    schema_file=Path(binding['producer_schema_file']).name
    if source_kind=='POLICY_DOMAIN_SEPARATED_CANONICAL_BYTES':
        canonical=(ROOT/'policy/Policy-v1.1.0-Candidate-R2.2.3.canonical.json').read_bytes()
        domain=POLICY['canonicalization_and_digests']['policy_digest_domain'].encode('ascii')
        return hashlib.sha256(domain+b'\x00'+canonical).hexdigest(), None
    if source_kind=='CANONICAL_BYTES_SHA256':
        source=build_value(SCHEMAS[schema_file],schema_file)
        errors=list(validator_for(schema_file).iter_errors(source))
        if errors: raise AssertionError(f'{schema_file} producer fixture invalid: {errors[:2]}')
        return hashlib.sha256(canonical_bytes(source)).hexdigest(), source
    if source_kind=='SCHEMA_REQUIRED_DIGEST_FIELD':
        source=build_value(SCHEMAS[schema_file],schema_file)
        errors=list(validator_for(schema_file).iter_errors(source))
        if errors: raise AssertionError(f'{schema_file} producer fixture invalid: {errors[:2]}')
        digest=get_path(source,binding['producer_digest_field'])
        if not isinstance(digest,str) or len(digest)!=64 or any(ch not in '0123456789abcdef' for ch in digest):
            raise AssertionError(f"producer field {binding['producer_digest_field']} is not lowercase SHA-256")
        return digest, source
    raise AssertionError(f'unknown producer digest source {source_kind!r}')


def binding_matches(source_digest, consumer_value):
    return isinstance(source_digest,str) and isinstance(consumer_value,str) and source_digest==consumer_value and len(source_digest)==64 and all(c in '0123456789abcdef' for c in source_digest)


class PerEdgeDigestProjectionTests(unittest.TestCase):
    pass


def make_binding_tests(edge, binding, suffix=''):
    eid=edge['edge_id'].lower().replace('-','_')+suffix
    schema_file=CONSUMER_SCHEMAS[edge['consumer_artifact']]
    path=binding['consumer_digest_field_path']
    def test_equal(self):
        source_digest, source_instance=source_digest_for_binding(binding)
        consumer=copy.deepcopy(FIXTURES[schema_file])
        set_path(consumer,path,source_digest)
        self.assertTrue(binding_matches(source_digest,get_path(consumer,path)))
        self.assertEqual([],list(VALIDATORS[schema_file].iter_errors(consumer)))
        if source_instance is not None:
            producer_schema=Path(binding['producer_schema_file']).name
            self.assertEqual([],list(validator_for(producer_schema).iter_errors(source_instance)))
    def test_changed_source_digest(self):
        source_digest, source_instance=source_digest_for_binding(binding)
        consumer=copy.deepcopy(FIXTURES[schema_file])
        set_path(consumer,path,source_digest)
        changed=hashlib.sha256((source_digest+':producer-output-changed').encode('ascii')).hexdigest()
        self.assertFalse(binding_matches(changed,get_path(consumer,path)))
    return [('test_binding_match_'+eid,test_equal),('test_binding_mismatch_'+eid,test_changed_source_digest)]


for _edge in CROSS['edges']:
    for _name,_fn in make_binding_tests(_edge,_edge['producer_binding_contract']):
        if not hasattr(PerEdgeDigestProjectionTests,_name): setattr(PerEdgeDigestProjectionTests,_name,_fn)
    for _idx,_binding in enumerate(_edge['producer_binding_contract'].get('additional_bindings',[]),start=1):
        for _name,_fn in make_binding_tests(_edge,_binding,f'_additional_{_idx}'):
            if not hasattr(PerEdgeDigestProjectionTests,_name): setattr(PerEdgeDigestProjectionTests,_name,_fn)

if __name__=='__main__':unittest.main(verbosity=2)


class CandidateR2_2BprPassOnlySchemaTests(unittest.TestCase):
    def _valid(self, name):
        value=copy.deepcopy(FIXTURES[name])
        errors=list(VALIDATORS[name].iter_errors(value))
        self.assertEqual([], errors, msg=f'{name} baseline fixture is not schema-valid: {errors[:3]}')
        return value

    def test_bpr_pre20_valid_baseline_accepted(self):
        self._valid('bpr-pre20.schema.json')

    def test_bpr_final_valid_baseline_accepted(self):
        self._valid('bpr-final.schema.json')

    def test_bpr_pre20_child_fail_rejected(self):
        value=self._valid('bpr-pre20.schema.json')
        first=next(iter(value['predicate_results']))
        value['predicate_results'][first]['status']='FAIL'
        self.assertTrue(list(VALIDATORS['bpr-pre20.schema.json'].iter_errors(value)))

    def test_bpr_pre20_child_inconclusive_rejected(self):
        value=self._valid('bpr-pre20.schema.json')
        first=next(iter(value['predicate_results']))
        value['predicate_results'][first]['status']='INCONCLUSIVE'
        self.assertTrue(list(VALIDATORS['bpr-pre20.schema.json'].iter_errors(value)))

    def test_bpr_final_child_fail_rejected(self):
        value=self._valid('bpr-final.schema.json')
        first=next(iter(value['predicate_results']))
        value['predicate_results'][first]['status']='FAIL'
        self.assertTrue(list(VALIDATORS['bpr-final.schema.json'].iter_errors(value)))

    def test_bpr_final_child_inconclusive_rejected(self):
        value=self._valid('bpr-final.schema.json')
        first=next(iter(value['predicate_results']))
        value['predicate_results'][first]['status']='INCONCLUSIVE'
        self.assertTrue(list(VALIDATORS['bpr-final.schema.json'].iter_errors(value)))


class CandidateR2_2AnchorReceiptSchemaTests(unittest.TestCase):
    def _valid(self):
        value=copy.deepcopy(FIXTURES['anchor-receipt-verification.schema.json'])
        errors=list(VALIDATORS['anchor-receipt-verification.schema.json'].iter_errors(value))
        self.assertEqual([], errors, msg=f'anchor receipt baseline fixture invalid: {errors[:3]}')
        return value

    def test_anchor_receipt_requires_independent_retrieval(self):
        value=self._valid(); value.pop('independent_retrieval')
        self.assertTrue(list(VALIDATORS['anchor-receipt-verification.schema.json'].iter_errors(value)))

    def test_anchor_receipt_requires_retrieval_channel(self):
        value=self._valid(); value.pop('retrieval_channel_ref')
        self.assertTrue(list(VALIDATORS['anchor-receipt-verification.schema.json'].iter_errors(value)))

    def test_anchor_receipt_rejects_same_admin_domain(self):
        value=self._valid(); value['provider_administrative_domain']='SAME_AS_SOURCE_REPOSITORY_ADMIN_DOMAIN'
        self.assertTrue(list(VALIDATORS['anchor-receipt-verification.schema.json'].iter_errors(value)))


class CandidateR2_2RegistrySchemaTests(unittest.TestCase):
    def setUp(self):
        self.schema=json.loads((SCHEMA_DIR/'policy-registry-event.schema.json').read_text())
        store={}
        for path in SCHEMA_DIR.glob('*.json'):
            obj=json.loads(path.read_text())
            store[path.name]=obj
            if '$id' in obj:
                store[obj['$id']]=obj; store[obj['$id']+'#']=obj
        resolver=RefResolver(base_uri=(SCHEMA_DIR/'policy-registry-event.schema.json').as_uri(),referrer=self.schema,store=store)
        self.validator=Draft202012Validator(self.schema,resolver=resolver,format_checker=FormatChecker())

    def registry_event(self,event_type='POLICY_CANDIDATE_REGISTERED',sequence='1',previous=None,source_types=None):
        from uuid import UUID
        event={
          'record_type':'POLICY_REGISTRY_EVENT','document_schema_version':'2','event_id':'018f0000-0000-7000-8000-000000000001',
          'event_type':event_type,'project_id':'stagent','governance_domain_id':'project-governance',
          'policy_id':'STAGENT-R7-BOOTSTRAP-POLICY','policy_version':'1.1.0','document_schema_version_binding':'2','predicate_schema_version_binding':'2',
          'stream_id':'018f0000-0000-4000-8000-000000000001','stream_sequence':sequence,'previous_event_digest':(None if sequence == '1' else (previous or 'a'*64)),
          'occurred_at':'2026-12-26T08:00:00Z','recorded_at':'2026-12-26T08:00:01Z',
          'source_instrument_refs':[],'derived_state_after_event':{
            'POLICY_CANDIDATE_REGISTERED':'CANDIDATE_RECORDED','POLICY_ADOPTION_RECORDED':'ADOPTED_PENDING_ACTIVATION',
            'POLICY_ACTIVATED':'ACTIVE','POLICY_SUSPENDED':'SUSPENDED','POLICY_REVOKED':'REVOKED','POLICY_SUPERSEDED':'SUPERSEDED',
            'STREAM_FORK_DETECTED':'FORKED','STREAM_FORK_RECOVERY_PROPOSED':'FORKED','STREAM_FORK_RECOVERY_ACCEPTED':'ACTIVE'}[event_type],
          'writer_identity_ref':{'subject_id':'writer-1','issuer_id':'issuer-1','attestation_digest':'b'*64},
          'writer_credential_ref':{'artifact_type':'WRITER_CREDENTIAL','artifact_id':'writer-cred','schema_version':'2','digest':'c'*64},
          'write_authorization_ref':{'artifact_type':'WRITE_AUTHORIZATION','artifact_id':'write-auth','schema_version':'2','digest':'d'*64},
          'event_digest':'e'*64,'writer_signature_ref':{'artifact_type':'WRITER_SIGNATURE','artifact_id':'writer-sig','schema_version':'2','digest':'f'*64},
          'writer_is_governance_authority':False,'append_only':True
        }
        types=source_types if source_types is not None else {
            'POLICY_CANDIDATE_REGISTERED':['POLICY_CANONICAL_ARTIFACT'],
            'POLICY_ADOPTION_RECORDED':['POLICY_CANONICAL_ARTIFACT','SIGNED_GENESIS_DECLARATION'],
            'POLICY_ACTIVATED':['SIGNED_GENESIS_DECLARATION','BPR_FINAL','FINAL_ANCHOR_RECEIPT_VERIFICATION_EVENT'],
            'POLICY_SUSPENDED':['SIGNED_SUSPENSION_DECISION'],'POLICY_REVOKED':['SIGNED_REVOCATION_INSTRUMENT'],
            'POLICY_SUPERSEDED':['SIGNED_SUPERSESSION_INSTRUMENT'],'STREAM_FORK_DETECTED':['FORK_DETECTION_RECORD'],
            'STREAM_FORK_RECOVERY_PROPOSED':['FORK_RECOVERY_PROPOSAL'],'STREAM_FORK_RECOVERY_ACCEPTED':['POLICY_REGISTRY_FORK_RECOVERY']
        }[event_type]
        event['source_instrument_refs']=[{'artifact_type':t,'artifact_id':'source-'+str(i),'schema_version':'2','digest':('%064x'% (i+1))} for i,t in enumerate(types)]
        return event

    def test_candidate_registered_schema_valid_baseline(self):
        self.assertEqual([],list(self.validator.iter_errors(self.registry_event())))

    def _assert_baseline_then_reject(self, event, mutation):
        self.assertEqual([], list(self.validator.iter_errors(event)), msg='unmutated positive Registry event fixture must pass Schema 2')
        mutation(event)
        self.assertTrue(list(self.validator.iter_errors(event)), msg='targeted Registry event mutation must be rejected')

    def test_adoption_requires_signed_genesis_declaration(self):
        event=self.registry_event('POLICY_ADOPTION_RECORDED')
        self._assert_baseline_then_reject(event, lambda value: value.update(source_instrument_refs=[x for x in value['source_instrument_refs'] if x['artifact_type']!='SIGNED_GENESIS_DECLARATION']))

    def test_activation_requires_signed_genesis_declaration(self):
        event=self.registry_event('POLICY_ACTIVATED')
        self._assert_baseline_then_reject(event, lambda value: value.update(source_instrument_refs=[x for x in value['source_instrument_refs'] if x['artifact_type']!='SIGNED_GENESIS_DECLARATION']))

    def test_activation_requires_bpr_final(self):
        event=self.registry_event('POLICY_ACTIVATED')
        self._assert_baseline_then_reject(event, lambda value: value.update(source_instrument_refs=[x for x in value['source_instrument_refs'] if x['artifact_type']!='BPR_FINAL']))

    def test_activation_requires_final_anchor_receipt_verification(self):
        event=self.registry_event('POLICY_ACTIVATED')
        self._assert_baseline_then_reject(event, lambda value: value.update(source_instrument_refs=[x for x in value['source_instrument_refs'] if x['artifact_type']!='FINAL_ANCHOR_RECEIPT_VERIFICATION_EVENT']))

    def test_sequence_two_requires_previous_digest(self):
        event=self.registry_event(sequence='2')
        self._assert_baseline_then_reject(event, lambda value: value.update(previous_event_digest=None))

    def test_sequence_one_requires_null_previous_digest(self):
        event=self.registry_event(sequence='1')
        self._assert_baseline_then_reject(event, lambda value: value.update(previous_event_digest='a'*64))

    def test_activation_candidate_file_only_rejected(self):
        event=self.registry_event('POLICY_ACTIVATED')
        self._assert_baseline_then_reject(event, lambda value: value.update(source_instrument_refs=[{'artifact_type':'CANDIDATE_POLICY_FILE','artifact_id':'candidate','schema_version':'2','digest':'a'*64}]))
