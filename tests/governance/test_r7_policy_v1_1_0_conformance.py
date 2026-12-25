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
def envelope():return {'challenge_record_id':'123e4567-e89b-42d3-a456-426614174001','challenge_payload_digest':dg('c'),'issued_at':iso(NOW),'expires_at':iso(NOW+timedelta(minutes=15)),'issuer_identity_ref':'verifier:account','issuer_key_fingerprint':dg('d'),'target_repository_id':'900001','target_issue_id':'900002','target_issue_number':7,'signature_profile_id':'STAGENT-R7-ED25519-JCS-SIGNATURE-V1','signature':base64.urlsafe_b64encode(bytes(range(64))).decode().rstrip('=')}
def comment(p,e):return {'surface':'REST_ISSUE_COMMENT','action':'COMMENT_CREATED','repository_id':e['target_repository_id'],'issue_id':e['target_issue_id'],'issue_number':e['target_issue_number'],'comment_id':'900003','body':'STAGENT-R7-ACCTV/1 '+e['challenge_payload_digest'],'user_id':p['github_numeric_user_id'],'created_at':iso(NOW+timedelta(minutes=1)),'updated_at':iso(NOW+timedelta(minutes=1)),'observed_at':iso(NOW+timedelta(minutes=2)),'retrieval_method':'OFFICIAL_GITHUB_REST_API_OVER_TLS','response_digest':dg('e'),'deleted':False}
def bp18():
 cs=list(V.MAX);p={'profile_id':'STAGENT-R7-BP18-FRESHNESS-PROFILE-V1','policy_version':'1.1.0','signed_at':iso(NOW-timedelta(minutes=3)),'signer_identity_ref':'verifier:bp18','signature_ref':'sig:profile','query_plan_digest':dg('f'),'source_classes':cs,'first_query_at':iso(NOW-timedelta(minutes=2))}
 aa=[]
 for i,c in enumerate(cs):aa.append({'source_id':f's{i}','source_class':c,'trust_basis_ref':'trust','query_scope':'all root subjects','query_started_at':iso(NOW-timedelta(minutes=2)),'query_completed_at':iso(NOW-timedelta(minutes=1)),'source_as_of_at':iso(NOW-timedelta(minutes=1)),'policy_max_age':V.MAX[c],'verifier_identity_ref':'verifier','result_ref':f'r{i}','coverage':{'complete':True,'covered_subjects':['claimant','witness','registry','credentials','anchors'],'uncovered_subjects':[]},'response_digest':dg(chr(97+i)),'attestation_signature_ref':f'sig{i}'})
 return {'profile':p,'attestations':aa}
def regpayload(seq='1',prev=None,role='FOUNDER_CLAIMANT_ASSERTION_ONLY'):
 return {'registry_id':'STAGENT-R7-POLICY-REGISTRY','registry_schema_version':'1','stream_id':'stream:claim','sequence':seq,'event_id':'123e4567-e89b-42d3-a456-426614174002','event_type':'GENESIS_CLAIM_SUBMITTED','occurred_at':iso(NOW),'policy_ref':{'policy_id':'STAGENT-R7-BOOTSTRAP-POLICY','policy_version':'1.1.0','schema_version':'2','predicate_schema_version':'2','policy_digest':dg('a')},'claim_ref':{'claim_id':'123e4567-e89b-42d3-a456-426614174000'},'content_digest':dg('b'),'previous_event_digest':prev,'signer':{'role':role,'identity_ref':'signer','key_fingerprint':dg('c')},'basis_ref':'basis:assertion'}
def rege(p,d='d'):return {'event_payload':p,'event_digest':dg(d),'signatures':[{'signer_identity_ref':'signer','key_fingerprint':dg('c'),'signature_profile_id':'STAGENT-R7-ED25519-JCS-SIGNATURE-V1','signature':base64.urlsafe_b64encode(bytes(range(64))).decode().rstrip('=')}]}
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
def n32():reject(lambda:V.check_selection({}, {'model_selection_record_digest':'x'}))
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
def n56():
 e1=rege(regpayload(), 'd');p2=regpayload('2',dg('f'));p2['event_id']='123e4567-e89b-42d3-a456-426614174003';e2=rege(p2,'e');reject(lambda:V.check_chain([e1,e2]))
def n57():
 e1=rege(regpayload(),'d');p2=regpayload();p2['event_id']='123e4567-e89b-42d3-a456-426614174003';e2=rege(p2,'e');reject(lambda:V.check_chain([e1,e2]),'conflicting')
def n58():
 c={'registry_id':'STAGENT-R7-POLICY-REGISTRY','stream_id':'stream:claim','sequence':'1','head_digest':dg('f'),'timestamp':iso(NOW),'registry_service_key_fingerprint':dg('a'),'signature':base64.urlsafe_b64encode(bytes(range(64))).decode().rstrip('='),'external_inclusion_proof_ref':'proof:1'};reject(lambda:V.check_checkpoint(c,dg('d'),'1'))
def n59():reject(lambda:V.check_ledger(dg('a'),dg('b'),True))
def n60():reject(lambda:V.pair('1.1.0','1','1'))
def n61():reject(lambda:V.pair('9.9.9','9','9'))
def n62():reject(lambda:V.historical_pair('1.1.0','2','2'))
def n63():
 f=ROOT/'docs/governance/audit-registry/r7-policy-v1.1.0-bp20-dependency-fix/source-v1.0.0/Stagent_R7_Bootstrap_Policy_v1_DRAFT.canonical.json';raw=f.read_bytes();reject(lambda:V.check_historical_bytes(raw+b' ',V.HISTORICAL[f.relative_to(ROOT).as_posix()]))
def n64():
 p=copy.deepcopy(P);p['registry_status']='ESTABLISHED';reject(lambda:V.check_status(p,p.keys()))
NEG={i:globals()[f'n{i:02d}'] for i in range(1,65)}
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
 def test_positive_genesis_claim_is_assertion_only(self):V.check_registry_event(regpayload(),rege(regpayload()))
 def test_positive_v1_source_bytes_preserved(self):V.check_historical(ROOT)
 def test_positive_bp20_is_not_final_receipt(self):V.check_bp20_state('PASS',None,None)
for i,fn in NEG.items():
 def make(f):
  def test(self):f()
  return test
 setattr(TestPolicyR7Conformance,f'test_neg_{i:02d}',make(fn))
if __name__=='__main__':unittest.main(verbosity=2)
