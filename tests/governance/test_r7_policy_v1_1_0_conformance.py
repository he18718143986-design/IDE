from __future__ import annotations
import base64,copy,hashlib,importlib.util,json,pathlib,unittest
from datetime import datetime,timedelta,timezone
from unittest.mock import patch
ROOT=pathlib.Path(__file__).resolve().parents[2]
s=importlib.util.spec_from_file_location('r7val',ROOT/'scripts/governance/r7_policy_v1_1_0/validate.py');V=importlib.util.module_from_spec(s);s.loader.exec_module(V)
P=V.strict_loads((ROOT/'docs/governance/audit-registry/r7-policy-v1.1.0-schema2-negative-tests/Stagent_R7_Bootstrap_Policy_v1.1.0_Candidate_R2_FROZEN.json').read_bytes())
M=V.strict_loads((ROOT/'docs/governance/audit-registry/r7-policy-v1.1.0-schema2-negative-tests/Stagent_R7_Bootstrap_Policy_v1.1.0_Candidate_R2_Freeze_Metadata.json').read_bytes())
NOW=datetime(2026,12,25,12,0,tzinfo=timezone.utc)
def iso(t):return t.isoformat().replace('+00:00','Z')
def dg(c='a'):return c*64
def nonce():return base64.urlsafe_b64encode(bytes(range(32))).decode().rstrip('=')
def payload():return {'claim_id':'123e4567-e89b-42d3-a456-426614174000','policy_digest':dg('a'),'scope_manifest_digest':dg('b'),'github_numeric_user_id':'248920177','challenge_nonce':nonce()}
def envelope():return {'challenge_record_id':'123e4567-e89b-42d3-a456-426614174001','challenge_payload_digest':dg('c'),'issued_at':iso(NOW),'expires_at':iso(NOW+timedelta(minutes=15)),'issuer_identity_ref':'verifier:account','issuer_key_fingerprint':dg('d'),'target_repository_id':'900001','target_issue_id':'900002','target_issue_number':7,'signature_profile_id':'STAGENT-R7-ED25519-JCS-SIGNATURE-V1','signature':base64.urlsafe_b64encode(bytes(range(64))).decode().rstrip('='),'supersedes_challenge_record_ids':[]}
def comment(p,e):return {'surface':'REST_ISSUE_COMMENT','action':'COMMENT_CREATED','repository_id':e['target_repository_id'],'issue_id':e['target_issue_id'],'issue_number':e['target_issue_number'],'comment_id':'900003','body':'STAGENT-R7-ACCTV/1 '+e['challenge_payload_digest'],'user_id':p['github_numeric_user_id'],'created_at':iso(NOW+timedelta(minutes=1)),'updated_at':iso(NOW+timedelta(minutes=1)),'observed_at':iso(NOW+timedelta(minutes=2)),'retrieval_method':'OFFICIAL_GITHUB_REST_API_OVER_TLS','response_digest':dg('e'),'deleted':False}
def bp18():
 cs=list(V.MAX);p={'profile_id':'STAGENT-R7-BP18-FRESHNESS-PROFILE-V1','policy_version':'1.1.0','signed_at':iso(NOW-timedelta(minutes=3)),'signer_identity_ref':'verifier:bp18','signature_ref':'sig:profile','query_plan_digest':dg('f'),'source_classes':cs,'first_query_at':iso(NOW-timedelta(minutes=2))}
 aa=[]
 for i,c in enumerate(cs):
  subjects=sorted(V.BP18_MINIMUM_SUBJECTS[c])
  aa.append({'source_id':f's{i}','source_class':c,'source_identity_ref':f'provider:{c}','source_identity_fingerprint':dg(chr(97+i)),'source_identity_attestation_ref':f'source-identity-attestation:{i}','source_contract_ref':f'source-contract:{i}','source_contract_classes':[c],'trust_basis_ref':f'trust:{c}','query_scope':'all root subjects and minimum coverage items','query_started_at':iso(NOW-timedelta(minutes=2)),'query_completed_at':iso(NOW-timedelta(minutes=1)),'source_as_of_at':iso(NOW-timedelta(seconds=90)),'clock_uncertainty_ms':1000,'policy_max_age':V.MAX[c],'verifier_identity_ref':f'verifier:{c}','result_ref':f'r{i}','coverage':{'complete':True,'covered_subjects':subjects,'uncovered_subjects':[],'covered_requirements':sorted(V.BP18_REQUIRED_COVERAGE[c])},'response_digest':dg(chr(97+i)),'attestation_signature_ref':f'sig{i}'})
 return {'profile':p,'attestations':aa}
def regpayload(seq='1',prev=None,role='FOUNDER_CLAIMANT_ASSERTION_ONLY'):
 return {'registry_id':'STAGENT-R7-POLICY-REGISTRY','registry_schema_version':'1','stream_id':'stream:claim','sequence':seq,'event_id':'123e4567-e89b-42d3-a456-426614174002','event_type':'GENESIS_CLAIM_SUBMITTED','occurred_at':iso(NOW),'policy_ref':{'policy_id':'STAGENT-R7-BOOTSTRAP-POLICY','policy_version':'1.1.0','schema_version':'2','predicate_schema_version':'2','policy_digest':dg('a')},'claim_ref':{'claim_id':'123e4567-e89b-42d3-a456-426614174000'},'content_digest':dg('b'),'previous_event_digest':prev,'signer':{'role':role,'identity_ref':'signer','key_fingerprint':dg('c')},'basis_ref':'basis:assertion'}
def rege(p,d='d',signatures=None,fork_resolution=None):
 if signatures is None:signatures=[{'signer_identity_ref':p['signer']['identity_ref'],'key_fingerprint':p['signer']['key_fingerprint'],'signer_role':p['signer']['role'],'signature_profile_id':'STAGENT-R7-ED25519-JCS-SIGNATURE-V1','signature':base64.urlsafe_b64encode(bytes(range(64))).decode().rstrip('=')}]
 out={'event_payload':p,'event_digest':dg(d),'signatures':signatures}
 if fork_resolution is not None:out['fork_resolution']=fork_resolution
 return out
def reject(fn,contains=None):
 try:fn()
 except (V.ValidationError,V.DuplicateJsonKey,ValueError,KeyError,TypeError) as e:
  if contains and contains not in str(e):raise AssertionError(str(e))
  return
 raise AssertionError('invalid input accepted')
def n01():reject(lambda:V.pair('1.0.0','2','2'))
def n02():reject(lambda:V.pair('1.1.0','1','2'))
def n03():reject(lambda:V.pair('1.1.0','2','1'))
def n04():reject(lambda:V.check_digest_domain('STAGENT-R7-BOOTSTRAP-POLICY-V1.1.0'))
def n05():reject(lambda:V.verify_frozen_hash((ROOT/'docs/governance/audit-registry/r7-policy-v1.1.0-schema2-negative-tests/Stagent_R7_Bootstrap_Policy_v1.1.0_Candidate_R2_FROZEN.json').read_bytes()+b' ',M))
def n06():reject(lambda:V.check_object_pair('{"a":1}','{"a":2}'))
def n07():reject(lambda:V.strict_loads('{"x":1,"x":2}'))
def n08():reject(lambda:V.strict_loads('{"x":"\\ud800"}'))
def n09():reject(lambda:V.strict_loads('{"x":NaN}'))
def n10():reject(lambda:V.check_predicates({'results':[{'predicate_id':f'BP-{i:02d}','status':'BLOCKED'} for i in range(1,20)]}))
def n11():
 r={'results':[{'predicate_id':f'BP-{i:02d}','status':'PASS','evidence_ref':'e','verifier_identity_ref':'v','signature_ref':'s'} for i in range(1,21)]};r['results'][0].pop('evidence_ref');reject(lambda:V.check_predicates(r))
def n12():reject(lambda:V.check_terminal({'predicate_ids':['BP-01','BP-20']},{},{},{},{},None,None))
def n13():reject(lambda:V.check_terminal({'predicate_ids':['BP-01'],'digest':'a'},{'references':['BPR_FINAL'],'bpr_pre20_digest':'a'},{},{},{},None,None))
def n14():reject(lambda:V.check_terminal({'predicate_ids':['BP-01'],'digest':'a'},{'bpr_pre20_digest':'a','digest':'b'},{'bpr_pre20_digest':'wrong','transition_digest':'b'},{},{},None,None))
def n15():reject(lambda:V.check_terminal({'predicate_ids':['BP-01'],'digest':'a'},{'bpr_pre20_digest':'a','digest':'b'},{'bpr_pre20_digest':'a','transition_digest':'b','digest':'c'},{'bpr_pre20_digest':'a','bp20_result_digest':'wrong'},{},None,None))
def n16():reject(lambda:V.check_terminal({'predicate_ids':['BP-01'],'digest':'a'},{'bpr_pre20_digest':'a','digest':'b'},{'bpr_pre20_digest':'a','transition_digest':'b','digest':'c'},{'bpr_pre20_digest':'a','bp20_result_digest':'c','digest':'d'},{'bpr_final_digest':'d','transition_digest':'bad'},None,None))
def n17():reject(lambda:V.check_terminal({'predicate_ids':['BP-01'],'digest':'a'},{'bpr_pre20_digest':'a','digest':'b'},{'bpr_pre20_digest':'a','transition_digest':'b','digest':'c'},{'bpr_pre20_digest':'a','bp20_result_digest':'c','digest':'d'},{'bpr_final_digest':'d','transition_digest':'b','receipt_digest':'r'},None,None))
def n18():reject(lambda:V.check_evidence_refs({'digest':'e0'},{'digest':'e1','e0_digest':'e0'},{'e1_digest':'e1','receipt_digest':'ia'},{'initial_anchor_receipt_digest':'wrong'}))
def n19():reject(lambda:V.check_terminal({'predicate_ids':['BP-01'],'digest':'a'},{'bpr_pre20_digest':'a','digest':'b'},{'bpr_pre20_digest':'a','transition_digest':'b','digest':'c'},{'bpr_pre20_digest':'a','bp20_result_digest':'c','digest':'d'},{'bpr_final_digest':'d','transition_digest':'b'},None,{'created_after_receipt_verification':False}))
def n20():reject(lambda:V.check_policy_scope({'policy_ref':{'policy_id':'STAGENT-R7-BOOTSTRAP-POLICY','policy_version':'1.0.0','schema_version':'1'},'scope_manifest_digest':'s'},P,{'digest':'s'}))
def n21():reject(lambda:V.check_policy_scope({'policy_ref':{'policy_id':'STAGENT-R7-BOOTSTRAP-POLICY','policy_version':'1.1.0','schema_version':'2'},'scope_manifest_digest':'s1'},P,{'digest':'s2'}))
def n22():reject(lambda:V.check_evidence_refs({'digest':'e0'},{'digest':'e1','e0_digest':'wrong'},{'e1_digest':'e1','receipt_digest':'ia'},{'initial_anchor_receipt_digest':'ia'}))
def n23():
 d=json.loads((ROOT/'docs/governance/audit-registry/r7-policy-v1.1.0-bp20-dependency-fix/bp20-dag/r7-bootstrap-dependency-graph.json').read_text());d['dependencies']['T'].remove('BPR_PRE20')
 sp2=importlib.util.spec_from_file_location('dag',ROOT/'scripts/governance/validate_r7_bootstrap_dag.py');D=importlib.util.module_from_spec(sp2);sp2.loader.exec_module(D);reject(lambda:D.validate_graph(d))
def n24():
 f=ROOT/'docs/governance/audit-registry/r7-policy-v1.1.0-bp20-dependency-fix/source-v1.0.0/Stagent_R7_Bootstrap_Policy_v1_DRAFT.json';raw=f.read_bytes();reject(lambda:V.check_historical_bytes(raw+b' ',V.HISTORICAL[f.relative_to(ROOT).as_posix()]))
def n25():reject(lambda:V.check_bp20_state('PASS',None,{'created_after_receipt_verification':True}))
def n26():reject(lambda:V.check_ci_evidence({'source_kind':'GITHUB_ACTIONS_CI','satisfies_predicate':'BP-13'}))
def n27():
 p=payload();p['declaration_digest']=dg('e');reject(lambda:V.check_payload(p))
def n28():
 p=payload();p.pop('github_numeric_user_id');reject(lambda:V.check_payload(p))
def n29():
 p=payload();e=envelope();o=comment(p,e);old=[{'challenge_record_id':e['challenge_record_id'],'comment_id':o['comment_id'],'payload_digest':e['challenge_payload_digest']}];o2=dict(o);o2['comment_id']='900004';reject(lambda:V.consume(old,o2,e),'replay')
def n30():reject(lambda:V.check_e1({'frozen_at':iso(NOW-timedelta(minutes=2)),'initial_anchor_receipt':{}},{'created_at':iso(NOW)}))
def n31():reject(lambda:V.check_e1({'frozen_at':iso(NOW+timedelta(minutes=1))},{'created_at':iso(NOW)}))
def n32():reject(lambda:V.check_model_selection(True,None,{'model_selection_record_digest':'x'}))
def n33():
 b=bp18();b['attestations'].pop();reject(lambda:V.check_bp18(b,iso(NOW)))
def n34():
 b=bp18();b['attestations'][0]['source_as_of_at']=iso(NOW-timedelta(minutes=10));reject(lambda:V.check_bp18(b,iso(NOW)))
def n35():
 m=copy.deepcopy(M);m['adoption_state']='ADOPTED';reject(lambda:V.check_candidate(m,P))
def n36():
 p=copy.deepcopy(P);p['policy_status']='ACTIVE';reject(lambda:V.check_policy(p))
def n37():reject(lambda:V.pair('1.1.0','2','1'))
def n38():
 b=bp18();b['attestations'][0].pop('attestation_signature_ref');reject(lambda:V.check_bp18(b,iso(NOW)))
def n39():reject(lambda:V.check_bp18_verdict('BLOCKED','FINAL_ANCHOR_RECEIPT_NOT_YET_CREATED',bp18(),iso(NOW)))
def n40():
 p=payload();p['github_numeric_user_id']=248920177;reject(lambda:V.check_payload(p))
def n41():reject(lambda:V.strict_loads('{"claim_id":"x","claim_id":"y"}'))
def n42():
 p=payload();p['challenge_nonce']+='=';reject(lambda:V.check_payload(p))
def n43():
 with patch.object(V.secrets,'token_bytes',return_value=bytes(range(32))) as m:
  v=V.make_nonce();m.assert_called_once_with(32)
 if len(v)!=43:raise AssertionError('wrong nonce length')
def n44():
 p=payload();p['policy_digest']='SHA256:'+dg('a');reject(lambda:V.check_payload(p))
def n45():
 p=payload();e=envelope();e['expires_at']=iso(NOW+timedelta(minutes=16));reject(lambda:V.check_envelope(p,e,dg('c')))
def n46():
 p=payload();e=envelope();o=comment(p,e);o['updated_at']=iso(NOW+timedelta(minutes=2));reject(lambda:V.check_comment(p,e,o))
def n47():
 b=bp18();b['profile']['signed_at']=iso(NOW+timedelta(minutes=1));reject(lambda:V.check_bp18(b,iso(NOW)))
def n48():
 b=bp18();b['attestations'][0]['policy_max_age']='PT10M';reject(lambda:V.check_bp18(b,iso(NOW)))
def n49():
 b=bp18();b['attestations'][0].pop('source_as_of_at');reject(lambda:V.check_bp18(b,iso(NOW)))
def n50():
 b=bp18();b['attestations'][0]['coverage']['complete']=False;reject(lambda:V.check_bp18(b,iso(NOW)))
def n51():reject(lambda:V.check_selection({}, {'model_selection_record_digest':'x'}))
def n52():
 r={'record_id':'MODEL_B_SELECTION_RECORD','selection_record_id':'s','selected_model':'MODEL_B_FOUNDER_GOVERNED_GENESIS','decision_source_ref':'decision','decision_timestamp':iso(NOW),'decision_timezone':'UTC','exact_statement_digest':dg('a'),'record_created_at':iso(NOW),'verifier_or_integrity_reference':'ref','integrity_digest':dg('b')};reject(lambda:V.check_selection(r,{'model_selection_record_digest':dg('c')}))
def n53():reject(lambda:V.check_registry_event(regpayload(role='REGISTRY_WRITER'),rege(regpayload(role='REGISTRY_WRITER'))))
def n54():
 m=copy.deepcopy(M);m['candidate_state']='ACTIVE';reject(lambda:V.check_candidate(m,P))
def n55():
 p=regpayload();e=rege(p);e['signatures']=[];reject(lambda:V.check_registry_event(p,e))
 p2=regpayload();p2.pop('signer');reject(lambda:V.check_registry_event(p2,rege(p2)))
 p3=regpayload();p3.pop('basis_ref');reject(lambda:V.check_registry_event(p3,rege(p3)))
def n56():
 p1=regpayload();e1=rege(p1,'d');p2=regpayload('2',dg('f'));p2['event_id']='123e4567-e89b-42d3-a456-426614174003';e2=rege(p2,'e');reject(lambda:V.check_chain([e1,e2],'stream:claim',p1['policy_ref'],p1['claim_ref']['claim_id']))
def n57():
 p1=regpayload();e1=rege(p1,'d');p2=regpayload();p2['event_id']='123e4567-e89b-42d3-a456-426614174003';e2=rege(p2,'e');reject(lambda:V.check_chain([e1,e2],'stream:claim',p1['policy_ref'],p1['claim_ref']['claim_id']),'conflicting')
def n58():
 c={'registry_id':'STAGENT-R7-POLICY-REGISTRY','stream_id':'stream:claim','sequence':'1','head_digest':dg('f'),'timestamp':iso(NOW),'clock_uncertainty_ms':0,'registry_service_key_fingerprint':dg('a'),'signature':base64.urlsafe_b64encode(bytes(range(64))).decode().rstrip('='),'external_inclusion_proof_ref':'proof:1'};reject(lambda:V.check_checkpoint(c,dg('d'),'1','stream:claim',iso(NOW)))
def n59():reject(lambda:V.check_ledger(dg('a'),dg('b'),True))
def n60():reject(lambda:V.pair('1.1.0','1','1'))
def n61():reject(lambda:V.pair('9.9.9','9','9'))
def n62():reject(lambda:V.historical_pair('1.1.0','2','2'))
def n63():
 f=ROOT/'docs/governance/audit-registry/r7-policy-v1.1.0-bp20-dependency-fix/source-v1.0.0/Stagent_R7_Bootstrap_Policy_v1_DRAFT.canonical.json';raw=f.read_bytes();reject(lambda:V.check_historical_bytes(raw+b' ',V.HISTORICAL[f.relative_to(ROOT).as_posix()]))
def n64():
 p=copy.deepcopy(P);p['registry_status']='ESTABLISHED';reject(lambda:V.check_status(p,p.keys()))

def terminal_bundle():
 up={'policy_digest':dg('a'),'declaration_digest':dg('b'),'scope_manifest_digest':dg('c'),'e0_digest':dg('d'),'e1_digest':dg('e'),'initial_anchor_receipt_digest':dg('6')}
 pre={'predicate_ids':[f'BP-{i:02d}' for i in range(1,20)],'digest':dg('1'),'claim_id':'123e4567-e89b-42d3-a456-426614174000','declaration_version':1,'initial_anchor_receipt_digest':dg('6'),'upstream_digests':copy.deepcopy(up)}
 tr={'intent':{'claim_id':pre['claim_id'],'declaration_version':1,'target_state':V.TERMINAL_STATE,'final_anchor_request_id':'123e4567-e89b-42d3-a456-426614174099','authority_effective_at_rule':V.TERMINAL_TIME_RULE,'unresolved_placeholders':[],'bpr_pre20_digest':pre['digest'],'upstream_digests':up},'intent_digest':dg('2')}
 b20={'bpr_pre20_digest':pre['digest'],'transition_digest':tr['intent_digest'],'status':'PASS','claim_id':pre['claim_id'],'declaration_version':1,'digest':dg('3')}
 final={'bpr_pre20_digest':pre['digest'],'bp20_result_digest':b20['digest'],'predicate_ids':[f'BP-{i:02d}' for i in range(1,21)],'claim_id':pre['claim_id'],'declaration_version':1,'digest':dg('4')}
 fa={'bpr_final_digest':final['digest'],'transition_digest':tr['intent_digest'],'final_anchor_request_id':tr['intent']['final_anchor_request_id'],'upstream_digests':up}
 return pre,tr,b20,final,fa
def fork_envelope():
 p=regpayload(role='DUAL_INDEPENDENT_VERIFIER_RESOLUTION');p['event_type']='REGISTRY_FORK_RESOLUTION'
 heads=[{'stream_id':'stream:claim','sequence':'2','head_digest':dg('d'),'previous_event_digest':dg('c')},{'stream_id':'stream:claim','sequence':'2','head_digest':dg('e'),'previous_event_digest':dg('c')}]
 refs=[{'head_digest':h['head_digest'],'branch_ref':f'branch:{i}'} for i,h in enumerate(heads)]
 sigs=[{'signer_identity_ref':f'verifier:{i}','key_fingerprint':dg(chr(101+i)),'signer_role':'INDEPENDENT_VERIFIER_ATTESTATION','independence_attestation_ref':f'independence:{i}','signature_profile_id':'STAGENT-R7-ED25519-JCS-SIGNATURE-V1','signature':base64.urlsafe_b64encode(bytes([i])*64).decode().rstrip('=')} for i in range(2)]
 fr={'resolution_id':'123e4567-e89b-42d3-a456-426614174098','competing_branch_heads':heads,'preserved_branch_refs':refs,'consistency_proof_refs':['proof:one','proof:two'],'canonical_head_digest':dg('d'),'independence_assessment_refs':['independence:0','independence:1']}
 return p,rege(p,'f',sigs,fr),heads
def n65():
 b=bp18();a=b['attestations'][0];a['coverage']['covered_requirements'].pop();reject(lambda:V.check_bp18(b,iso(NOW)))
def n66():
 b=bp18();b['attestations'][1]['source_id']=b['attestations'][0]['source_id'];reject(lambda:V.check_bp18(b,iso(NOW)))
def n67():
 b=bp18();a=b['attestations'][0];a['source_as_of_at']=iso(NOW-timedelta(minutes=3,seconds=30));a['clock_uncertainty_ms']=120000;reject(lambda:V.check_bp18(b,iso(NOW)),'INCONCLUSIVE')
def n68():reject(lambda:V.check_e1({'frozen_at':iso(NOW-timedelta(minutes=2)),'evidence':{'nested':{'initial_anchor_receipt':{}}}},{'created_at':iso(NOW)}))
def n69():reject(lambda:V.check_e1({'frozen_at':iso(NOW-timedelta(minutes=2)),'items':[{'output':'FINAL_ANCHOR_PAYLOAD'}]},{'created_at':iso(NOW)}))
def n70():
 p=regpayload();p['policy_ref']['schema_version']='1';reject(lambda:V.check_registry_event(p,rege(p)))
def n71():
 p1=regpayload();e1=rege(p1,'d');p2=regpayload('2',dg('d'));p2['event_id']='123e4567-e89b-42d3-a456-426614174003';p2['claim_ref']['claim_id']='123e4567-e89b-42d3-a456-426614174004';reject(lambda:V.check_chain([e1,rege(p2,'e')],'stream:claim',p1['policy_ref'],p1['claim_ref']['claim_id']))
def n72():
 c={'registry_id':'STAGENT-R7-POLICY-REGISTRY','stream_id':'wrong:stream','sequence':'1','head_digest':dg('d'),'timestamp':iso(NOW-timedelta(minutes=10)),'clock_uncertainty_ms':1000,'registry_service_key_fingerprint':dg('a'),'signature':base64.urlsafe_b64encode(bytes(range(64))).decode().rstrip('='),'external_inclusion_proof_ref':'proof:1'}
 reject(lambda:V.check_checkpoint(c,dg('d'),'1','stream:claim',iso(NOW)))
def n73():
 p,e,heads=fork_envelope();e['signatures'][1]['signer_identity_ref']=e['signatures'][0]['signer_identity_ref'];reject(lambda:V.check_fork_resolution(e,heads,{'claimant','registry-operator'}))
def n74():
 p,e,heads=fork_envelope();e['fork_resolution']['preserved_branch_refs'].pop();reject(lambda:V.check_fork_resolution(e,heads,{'claimant','registry-operator'}))
def n75():
 pre,tr,b20,final,fa=terminal_bundle();tr['intent']['target_state']='ACTIVE';reject(lambda:V.check_terminal(pre,tr,b20,final,fa))
def n76():
 pre,tr,b20,final,fa=terminal_bundle();tr['intent']['final_anchor_request_id']='{{PENDING}}';tr['intent']['unresolved_placeholders']=['final_anchor_request_id'];reject(lambda:V.check_terminal(pre,tr,b20,final,fa))
def n77():
 old={'claim_id':payload()['claim_id'],'policy_digest':payload()['policy_digest'],'scope_manifest_digest':payload()['scope_manifest_digest'],'github_numeric_user_id':payload()['github_numeric_user_id'],'challenge_record_id':'123e4567-e89b-42d3-a456-426614174055','expires_at':iso(NOW+timedelta(minutes=5)),'consumed':False,'revoked':False,'superseded':False,'challenge_nonce':nonce()}
 p=payload();p['challenge_nonce']=base64.urlsafe_b64encode(b'Z'*32).decode().rstrip('=');e=envelope();e['supersedes_challenge_record_ids']=[]
 reject(lambda:V.check_challenge_lifecycle([old],p,e,iso(NOW),dg('c')))
def n78():
 old={'claim_id':payload()['claim_id'],'policy_digest':payload()['policy_digest'],'scope_manifest_digest':payload()['scope_manifest_digest'],'github_numeric_user_id':payload()['github_numeric_user_id'],'challenge_record_id':'123e4567-e89b-42d3-a456-426614174055','expires_at':iso(NOW+timedelta(minutes=5)),'consumed':False,'revoked':False,'superseded':False,'challenge_nonce':nonce()}
 p=payload();p['challenge_nonce']=base64.urlsafe_b64encode(b'Z'*32).decode().rstrip('=');e=envelope();e['supersedes_challenge_record_ids']=[old['challenge_record_id']]
 revoked=V.check_challenge_lifecycle([old],p,e,iso(NOW),dg('c'));o=comment(payload(),envelope());old_e=envelope();old_e['challenge_record_id']=old['challenge_record_id'];reject(lambda:V.consume([],o,old_e,revoked_ids=revoked),'superseded')
def n79():
 p=regpayload();p['policy_ref']['policy_version']='1.1.0';p['policy_ref']['schema_version']='2';p['policy_ref']['predicate_schema_version']='1';reject(lambda:V.check_registry_event(p,rege(p)))


def n80():
 e=envelope();e['issued_at']=iso(NOW-timedelta(minutes=20));e['expires_at']=iso(NOW-timedelta(minutes=5));reject(lambda:V.check_challenge_consumable(e,iso(NOW)))
def n81():
 p,e,heads=fork_envelope();reject(lambda:V.check_fork_resolution(e,heads,{'claimant','verifier:0'}))
def n82():
 p,e,heads=fork_envelope();reject(lambda:V.check_fork_resolution(e,heads[:1],{'claimant','registry-operator'}))


def n83():
 b=bp18();b['attestations'][0].pop('source_identity_attestation_ref');reject(lambda:V.check_bp18(b,iso(NOW)))
def n84():
 b=bp18();b['attestations'][1]['source_identity_ref']=b['attestations'][0]['source_identity_ref'];reject(lambda:V.check_bp18(b,iso(NOW)))
def n85():
 b=bp18();b['attestations'][0]['source_contract_classes']=['SIGNED_DISCLOSURES_AND_CHALLENGE_CHANNELS'];reject(lambda:V.check_bp18(b,iso(NOW)))


def n86():
 reject(lambda:V.check_e1({'frozen_at':iso(NOW-timedelta(minutes=2)),'evidence':{'nested':{'initialAnchorReceiptDigest':dg('a')}}},{'created_at':iso(NOW)}))
def n87():
 reject(lambda:V.check_e1({'frozen_at':iso(NOW-timedelta(minutes=2)),'items':[{'terminalTransitionIntentDigest':dg('b')}]},{'created_at':iso(NOW)}))
def n88():
 b=bp18();a=b['attestations'][0];qe=V.dt(a['query_completed_at']);a['source_as_of_at']=iso(qe-timedelta(milliseconds=500));reject(lambda:V.check_bp18(b,iso(NOW)),'INCONCLUSIVE')
def n89():
 b=bp18();b['profile']['signed_at']=iso(V.dt(b['profile']['first_query_at'])-timedelta(milliseconds=500));reject(lambda:V.check_bp18(b,iso(NOW)),'INCONCLUSIVE')
def n90():
 b=bp18();b['attestations'][0]['query_completed_at']=iso(NOW-timedelta(milliseconds=500));reject(lambda:V.check_bp18(b,iso(NOW)),'INCONCLUSIVE')
def n91():
 p1=regpayload();e1=rege(p1,'d');reject(lambda:V.check_chain([e1]))
def n92():
 p1=regpayload();e1=rege(p1,'d');reject(lambda:V.check_chain([e1],'different:stream',p1['policy_ref'],p1['claim_ref']['claim_id']),'stream_id mismatch')
def n93():
 old={'claim_id':payload()['claim_id'],'policy_digest':payload()['policy_digest'],'scope_manifest_digest':payload()['scope_manifest_digest'],'github_numeric_user_id':payload()['github_numeric_user_id'],'challenge_record_id':'123e4567-e89b-42d3-a456-426614174055','expires_at':iso(NOW+timedelta(minutes=5)),'consumed':False,'revoked':False,'superseded':False,'challenge_nonce':nonce()}
 p=payload();p['github_numeric_user_id']='999999999';p['challenge_nonce']=base64.urlsafe_b64encode(b'Z'*32).decode().rstrip('=');e=envelope();e['supersedes_challenge_record_ids']=[old['challenge_record_id']]
 reject(lambda:V.check_challenge_lifecycle([old],p,e,iso(NOW),dg('c')),'cannot change policy, scope or GitHub')
def n94():
 pre,tr,b20,final,fa=terminal_bundle();tr['intent']['upstream_digests']['scope_manifest_digest']=dg('f');reject(lambda:V.check_terminal(pre,tr,b20,final,fa))
def n95():
 reject(lambda:V.check_e1({'frozen_at':iso(NOW-timedelta(minutes=2)),'record':{'stateRecognitionRecord':{'ref':'x'}}},{'created_at':iso(NOW)}))

def n96():
 p=payload();e=envelope()
 reject(lambda:V.check_challenge_lifecycle([],p,e,iso(NOW),dg('f')),'challenge payload digest mismatch')

def n97():
 reject(lambda:V.check_e1({'frozen_at':iso(NOW-timedelta(minutes=2)),'evidence':{'nested':{'initial_anchor_receipt_sha256':dg('a')}}},{'created_at':iso(NOW)}))
def n98():
 reject(lambda:V.check_e1({'frozen_at':iso(NOW-timedelta(minutes=2)),'record':{'state_recognition_record_sha256':dg('b')}},{'created_at':iso(NOW)}))

NEG={i:globals()[f'n{i:02d}'] for i in range(1,99)}
class TestPolicyR7Conformance(unittest.TestCase):
 def test_positive_document_schema_2(self):V.check_policy(P)
 def test_positive_predicate_schema_2(self):V.check_schema(P['predicate_schema'],'predicate-schema-v2.schema.json')
 def test_positive_file_hash_not_policy_digest(self):
  V.verify_frozen_hash((ROOT/'docs/governance/audit-registry/r7-policy-v1.1.0-schema2-negative-tests/Stagent_R7_Bootstrap_Policy_v1.1.0_Candidate_R2_FROZEN.json').read_bytes(),M)
 def test_positive_version_pair(self):V.pair('1.1.0','2','2')
 def test_positive_exact_challenge(self):V.check_payload(payload())
 def test_positive_idempotent_comment_reread(self):
  p=payload();e=envelope();o=comment(p,e);old=[{'challenge_record_id':e['challenge_record_id'],'comment_id':o['comment_id'],'payload_digest':e['challenge_payload_digest']}];self.assertEqual(V.consume(old,o,e),'IDEMPOTENT_REPEAT_READ')
 def test_positive_fresh_bp18_snapshot(self):V.check_bp18(bp18(),iso(NOW))
 def test_positive_bp18_multi_class_contract_reuses_same_authenticated_response(self):
  b=bp18();a0,a1=b['attestations'][0],b['attestations'][1];classes=[a0['source_class'],a1['source_class']]
  for field in ('source_id','source_identity_ref','source_identity_fingerprint','source_identity_attestation_ref','source_contract_ref','response_digest','trust_basis_ref','query_scope','query_started_at','query_completed_at','source_as_of_at'):
   a1[field]=a0[field]
  a0['source_contract_classes']=classes;a1['source_contract_classes']=classes
  V.check_bp18(b,iso(NOW))

 def test_positive_valid_terminal_intent(self):V.check_terminal(*terminal_bundle())
 def test_positive_registry_chain_identity(self):
  p1=regpayload();e1=rege(p1,'d');p2=regpayload('2',dg('d'));p2['event_id']='123e4567-e89b-42d3-a456-426614174003';e2=rege(p2,'e');self.assertEqual(V.check_chain([e1,e2],'stream:claim',p1['policy_ref'],p1['claim_ref']['claim_id']),dg('e'))
 def test_positive_challenge_consumable(self):V.check_challenge_consumable(envelope(),iso(NOW+timedelta(minutes=5)))
 def test_positive_checkpoint_current_bound_stream(self):
  c={'registry_id':'STAGENT-R7-POLICY-REGISTRY','stream_id':'stream:claim','sequence':'1','head_digest':dg('d'),'timestamp':iso(NOW),'clock_uncertainty_ms':0,'registry_service_key_fingerprint':dg('a'),'signature':base64.urlsafe_b64encode(bytes(range(64))).decode().rstrip('='),'external_inclusion_proof_ref':'proof:1'}
  V.check_checkpoint(c,dg('d'),'1','stream:claim',iso(NOW))
 def test_positive_fork_resolution(self):
  p,e,heads=fork_envelope();V.check_registry_event(p,e,observed_heads=heads,banned_identity_refs={'claimant','registry-operator'});V.check_fork_resolution(e,heads,{'claimant','registry-operator'})
 def test_positive_challenge_reissue(self):
  old={'claim_id':payload()['claim_id'],'policy_digest':payload()['policy_digest'],'scope_manifest_digest':payload()['scope_manifest_digest'],'github_numeric_user_id':payload()['github_numeric_user_id'],'challenge_record_id':'123e4567-e89b-42d3-a456-426614174055','expires_at':iso(NOW+timedelta(minutes=5)),'consumed':False,'revoked':False,'superseded':False,'challenge_nonce':nonce()};p=payload();p['challenge_nonce']=base64.urlsafe_b64encode(b'Z'*32).decode().rstrip('=');e=envelope();e['supersedes_challenge_record_ids']=[old['challenge_record_id']];self.assertEqual(V.check_challenge_lifecycle([old],p,e,iso(NOW),dg('c')),{old['challenge_record_id']})
 def test_positive_e1_recursive_allowlist(self):V.check_e1({'frozen_at':iso(NOW-timedelta(minutes=2)),'witness':{'attestation_ref':'witness:sig'},'evidence_refs':['identity:ref']},{'created_at':iso(NOW)})
 def test_positive_genesis_claim_is_assertion_only(self):V.check_registry_event(regpayload(),rege(regpayload()))
 def test_positive_v1_source_bytes_preserved(self):V.check_historical(ROOT)
 def test_positive_bp20_is_not_final_receipt(self):V.check_bp20_state('PASS',None,None)
for i,fn in NEG.items():
 def make(f):
  def test(self):f()
  return test
 setattr(TestPolicyR7Conformance,f'test_neg_{i:02d}',make(fn))
if __name__=='__main__':unittest.main(verbosity=2)
