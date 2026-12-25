#!/usr/bin/env python3
from __future__ import annotations
import argparse,base64,hashlib,json,re,secrets,sys
from datetime import datetime,timedelta,timezone
from pathlib import Path
from jsonschema import Draft202012Validator,FormatChecker
ROOT=Path(__file__).resolve().parents[3]
SCHEMA_DIR=ROOT/'schemas/governance/r7'
D=re.compile(r'^[0-9a-f]{64}$')
MAX={'APPEND_ONLY_GOVERNANCE_REGISTER':'PT5M','IDENTITY_AND_SIGNING_CREDENTIAL_STATUS':'PT5M','ACCOUNT_CONTROL_AND_SECURITY_STATUS':'PT5M','ANCHOR_PROVIDER_AND_TRANSPARENCY_LOG_STATUS':'PT5M','SIGNED_DISCLOSURES_AND_CHALLENGE_CHANNELS':'PT24H'}
HISTORICAL={
'docs/governance/audit-registry/r7-policy-v1.1.0-bp20-dependency-fix/source-v1.0.0/Stagent_R7_Bootstrap_Policy_v1_DRAFT.json':'ec0b7b17bab0df62ef9ad6dedab199e6a4c6e841',
'docs/governance/audit-registry/r7-policy-v1.1.0-bp20-dependency-fix/source-v1.0.0/Stagent_R7_Bootstrap_Policy_v1_DRAFT.canonical.json':'94e0486067666b94ed4619edc2c32d7445e6ad07'}
EVENT_CLASS={'GENESIS_CLAIM_SUBMITTED':'claimant_assertion_only','DISPUTE_REPORT_RECEIVED':'third_party_reporter_assertion_only','POLICY_ADOPTED_PENDING_ACTIVATION':'independent_verifier_attestation','INITIAL_GENESIS_ANCHOR_VERIFIED':'independent_verifier_attestation','BPR_PRE20_RECORDED':'independent_verifier_attestation','TERMINAL_TRANSITION_INTENT_RECORDED':'independent_verifier_attestation','BP20_RESULT_RECORDED':'independent_verifier_attestation','BPR_FINAL_RECORDED':'independent_verifier_attestation','FINAL_ESTABLISHMENT_ANCHOR_VERIFIED':'independent_verifier_attestation','AUTHORITY_STATE_RECOGNITION_ATTESTED':'independent_verifier_attestation','DISPUTE_CONFIRMED':'independent_verifier_attestation','AUTHORITY_REVOKED':'established_authority_decision','AUTHORITY_SUPERSEDED':'established_authority_decision','POLICY_SUPERSEDED':'established_authority_decision','KEY_ROTATED':'credential_issuer_or_independent_verifier','KEY_REVOKED':'credential_issuer_or_independent_verifier','REGISTRY_FORK_RESOLUTION':'dual_independent_verifier_resolution'}
AUTH={'AUTHORITY_REVOKED','AUTHORITY_SUPERSEDED','POLICY_SUPERSEDED'}
class ValidationError(ValueError):pass
class DuplicateJsonKey(ValidationError):pass
def _pairs(pairs):
 d={}
 for k,v in pairs:
  if k in d:raise DuplicateJsonKey('duplicate JSON key: '+k)
  d[k]=v
 return d
def _constant(x):raise ValidationError('non-I-JSON numeric constant: '+x)
def _unicode(x):
 if isinstance(x,str):
  if any(0xD800<=ord(c)<=0xDFFF for c in x):raise ValidationError('lone Unicode surrogate')
 elif isinstance(x,dict):
  for k,v in x.items():_unicode(k);_unicode(v)
 elif isinstance(x,list):
  for v in x:_unicode(v)
def strict_loads(raw):
 if isinstance(raw,bytes):
  if raw.startswith(b'\xef\xbb\xbf'):raise ValidationError('UTF-8 BOM forbidden')
  raw=raw.decode('utf-8','strict')
 x=json.loads(raw,object_pairs_hook=_pairs,parse_constant=_constant);_unicode(x);return x
def schema(name):return strict_loads((SCHEMA_DIR/name).read_bytes())
def check_schema(x,name):
 es=list(Draft202012Validator(schema(name),format_checker=FormatChecker()).iter_errors(x))
 if es:raise ValidationError(name+' rejected '+str(list(es[0].absolute_path))+': '+es[0].message)
def dt(x):
 try:t=datetime.fromisoformat(x.replace('Z','+00:00'))
 except Exception as e:raise ValidationError('invalid RFC3339 UTC time') from e
 if t.tzinfo is None or t.utcoffset()!=timedelta(0):raise ValidationError('timestamps must be UTC')
 return t
def verify_frozen_hash(raw,meta):
 h=hashlib.sha256(raw).hexdigest()
 if h!=meta.get('candidate_body_file_sha256_not_policy_digest'):raise ValidationError('frozen file-byte SHA256 mismatch; this is not Policy digest')
 if 'not RFC 8785' not in meta.get('candidate_body_file_hash_semantics','') and 'not the Policy domain-separated digest' not in meta.get('candidate_body_file_hash_semantics',''):raise ValidationError('file hash not qualified as non-Policy digest')
def git_blob(raw):return hashlib.sha1(b'blob '+str(len(raw)).encode()+b'\0'+raw).hexdigest()
def check_historical(root):
 for p,h in HISTORICAL.items():
  if git_blob((root/p).read_bytes())!=h:raise ValidationError('historical v1.0.0 source overwritten: '+p)
def check_historical_bytes(raw,h):
 if git_blob(raw)!=h:raise ValidationError('historical v1.0.0 source bytes changed')
def check_object_pair(a,b):
 if strict_loads(a)!=strict_loads(b):raise ValidationError('readable/canonical JSON objects differ')
def check_policy(p):
 check_schema(p,'policy-document-v2.schema.json');check_schema(p['predicate_schema'],'predicate-schema-v2.schema.json')
 if p['policy_id']!='STAGENT-R7-BOOTSTRAP-POLICY' or p['policy_version']!='1.1.0' or p['schema_id']!='STAGENT-R7-BOOTSTRAP-POLICY' or p['schema_version']!='2':raise ValidationError('Policy Document Schema 2 tuple mismatch')
 if p['predicate_schema']['schema_id']!='STAGENT-R7-BOOTSTRAP-PREDICATES' or p['predicate_schema']['schema_version']!='2':raise ValidationError('Predicate Schema 2 mismatch')
 if len(p['predicate_schema']['predicates'])!=20 or len(set(p['predicate_schema']['predicates']))!=20:raise ValidationError('BP-01..BP-20 not unique and complete')
 if any(k in p for k in ('policy_status','policy_digest','signature')):raise ValidationError('mutable status/digest/signature excluded from frozen body')
 if p['canonicalization_and_digests']['policy_digest_domain']!='STAGENT-R7-BOOTSTRAP-POLICY-V1':raise ValidationError('frozen digest domain mismatch')
 if p['versioning_policy']['policy_version_semantics']!='GOVERNANCE_RELEASE_IDENTIFIER_NOT_SEMVER':raise ValidationError('policy_version is not SemVer')
def pair(v,d,p):
 if (v,d,p) not in {('1.0.0','1','1'),('1.1.0','2','2')}:raise ValidationError('unsupported Policy/Document/Predicate schema combination')
def historical_pair(v,d,p,migration=None):
 if (v,d,p)==('1.0.0','1','1'):return
 if (v,d,p)==('1.1.0','2','2'):raise ValidationError('historical v1.0 cannot silently migrate to v1.1')
 if not migration or not migration.get('new_signed_attestation_ref') or not migration.get('original_digest_preserved'):raise ValidationError('migration lacks new signed attestation/original digest')
def check_digest_domain(x):
 if x!='STAGENT-R7-BOOTSTRAP-POLICY-V1':raise ValidationError('wrong Policy digest domain')
def check_status(p,keys=None):
 f={'policy_status','registry_status','derived_state','candidate_state','approval_state','adoption_state'}
 if f.intersection(p) or keys and f.intersection(set(keys)):raise ValidationError('dynamic lifecycle status in immutable Policy/digest input')
def check_candidate(m,p):
 if (m.get('candidate_state'),m.get('approval_state'),m.get('adoption_state'),m.get('signature_state'))!=('FROZEN_CANDIDATE_BODY','NOT_APPROVED','UNADOPTED','UNSIGNED'):raise ValidationError('Candidate state is overstated')
 if m.get('policy_digest_state')!='NOT_COMPUTED' or m.get('github_touched') not in (False,'false'):raise ValidationError('freeze metadata state mismatch')
 if 'policy_status' in p:raise ValidationError('policy_status must not be in Policy body')
def check_predicates(r):
 ids=[x.get('predicate_id') for x in r.get('results',[]) if isinstance(x,dict)]
 if len(ids)!=20 or set(ids)!={f'BP-{i:02d}' for i in range(1,21)}:raise ValidationError('BP-01..BP-20 exactly once')
 for x in r['results']:
  if x.get('status')=='PASS':
   if any(not x.get(k) for k in ('evidence_ref','verifier_identity_ref','signature_ref')):raise ValidationError('PASS without evidence/verifier/signature reference')
   if x.get('evidence_kind') in {'GITHUB_ACTIONS_CI','UNIT_TEST_CI','STRUCTURAL_CI'}:raise ValidationError('CI is not identity/rights/Witness/anchor evidence')
def make_nonce():
 b=secrets.token_bytes(32)
 if len(b)!=32:raise ValidationError('OS CSPRNG did not produce 32 bytes')
 return base64.urlsafe_b64encode(b).decode().rstrip('=')
def check_payload(p):
 check_schema(p,'account-control-challenge-v1.schema.json')
 b=base64.urlsafe_b64decode(p['challenge_nonce']+'=')
 if len(b)!=32 or base64.urlsafe_b64encode(b).decode().rstrip('=')!=p['challenge_nonce']:raise ValidationError('noncanonical 32-byte Base64url nonce')
def check_envelope(p,e,expected):
 check_payload(p);check_schema(e,'account-control-issuance-envelope-v1.schema.json')
 if e['challenge_payload_digest']!=expected:raise ValidationError('challenge payload digest mismatch')
 if dt(e['expires_at'])-dt(e['issued_at'])!=timedelta(minutes=15):raise ValidationError('challenge TTL must be 15 minutes')
def check_comment(p,e,o):
 check_schema(o,'github-issue-comment-observation-v1.schema.json')
 if (o['repository_id'],o['issue_id'],o['issue_number'])!=(e['target_repository_id'],e['target_issue_id'],e['target_issue_number']):raise ValidationError('comment target mismatch')
 if o['user_id']!=p['github_numeric_user_id'] or o['body']!='STAGENT-R7-ACCTV/1 '+e['challenge_payload_digest']:raise ValidationError('comment actor/body mismatch')
 if not dt(e['issued_at'])<=dt(o['created_at'])<=dt(e['expires_at']) or o['updated_at']!=o['created_at'] or o['deleted']:raise ValidationError('comment outside signed window or edited/deleted')
def consume(prior,o,e):
 for old in prior:
  if old.get('challenge_record_id')==e['challenge_record_id'] and old.get('comment_id')==o['comment_id'] and old.get('payload_digest')==e['challenge_payload_digest']:return 'IDEMPOTENT_REPEAT_READ'
  if old.get('challenge_record_id')==e['challenge_record_id'] and old.get('payload_digest')==e['challenge_payload_digest']:raise ValidationError('second distinct comment is replay')
 return 'FIRST_CONSUMPTION'
def check_bp18(b,evaluated):
 check_schema(b,'bp18-freshness-v1.schema.json');p=b['profile'];first=dt(p['first_query_at'])
 if dt(p['signed_at'])>=first or set(p['source_classes'])!=set(MAX):raise ValidationError('BP-18 profile not pre-signed or five families missing')
 now=dt(evaluated);seen=set()
 for a in b['attestations']:
  c=a['source_class'];seen.add(c)
  if a['policy_max_age']!=MAX[c]:raise ValidationError('BP-18 verifier relaxed Policy max age')
  qs,qe,asof=dt(a['query_started_at']),dt(a['query_completed_at']),dt(a['source_as_of_at'])
  if qs<first or qs>qe or qe>now or asof>qe:raise ValidationError('BP-18 query times inconsistent')
  age=timedelta(minutes=5) if MAX[c]=='PT5M' else timedelta(hours=24)
  if now-asof>age:raise ValidationError('BP-18 source stale')
  if not a['coverage']['complete'] or not a['coverage']['covered_subjects'] or a['coverage']['uncovered_subjects']:raise ValidationError('BP-18 source coverage incomplete')
 if seen!=set(MAX):raise ValidationError('BP-18 source family missing')
def check_bp18_verdict(status,reason,b,evaluated):
 if status=='PASS':
  if b is None:raise ValidationError('BP-18 PASS requires source bundle')
  check_bp18(b,evaluated)
 if status=='BLOCKED' and reason=='FINAL_ANCHOR_RECEIPT_NOT_YET_CREATED':raise ValidationError('Final Anchor receipt is not a BP-18 precondition')
def check_selection(r,e0):
 req={'selection_record_id','selected_model','decision_source_ref','decision_timestamp','decision_timezone','exact_statement_digest','record_created_at','verifier_or_integrity_reference','integrity_digest'}
 if not isinstance(r,dict) or not req.issubset(r) or r.get('record_id')!='MODEL_B_SELECTION_RECORD' or r.get('selected_model')!='MODEL_B_FOUNDER_GOVERNED_GENESIS':raise ValidationError('Model B Selection Record missing/invalid')
 if r['integrity_digest']!=e0.get('model_selection_record_digest'):raise ValidationError('E0 Selection Record digest mismatch')
def check_e1(e1,ia):
 forbidden={'IA_PAYLOAD','initial_anchor_payload','initial_anchor_receipt','anchor_receipt','receipt_timestamp','inclusion_proof','IA_RECEIPT_VERIFIED','BPR_PRE20','T','BP20_RESULT','BPR_FINAL','FA_PAYLOAD','FA_RECEIPT','STATE_RECOGNITION'}
 if forbidden.intersection(e1) or dt(e1['frozen_at'])>=dt(ia['created_at']) or e1.get('retroactive_writeback'):raise ValidationError('E1 violates freeze boundary')
def check_terminal(pre,t,b20,final,fa,receipt=None,recognition=None):
 if {'BP-20','BP-20_RESULT'}&set(pre.get('predicate_ids',[])):raise ValidationError('BPR_PRE20 includes BP20')
 if t.get('references_bpr_final') or 'BPR_FINAL' in t.get('references',[]) or t.get('bpr_pre20_digest')!=pre.get('digest'):raise ValidationError('T self/final reference or wrong BPR_PRE20')
 if b20.get('bpr_pre20_digest')!=pre.get('digest') or b20.get('transition_digest')!=t.get('digest'):raise ValidationError('BP20_RESULT must bind BPR_PRE20 and T')
 if final.get('bpr_pre20_digest')!=pre.get('digest') or final.get('bp20_result_digest')!=b20.get('digest'):raise ValidationError('BPR_FINAL lacks BP20_RESULT')
 if fa.get('bpr_final_digest')!=final.get('digest') or fa.get('transition_digest')!=t.get('digest') or {'receipt','receipt_digest'}&set(fa):raise ValidationError('Final Anchor payload binding/self-reference invalid')
 if recognition and (not receipt or not receipt.get('independently_verified') or not recognition.get('created_after_receipt_verification')):raise ValidationError('recognition before receipt verification')
def check_policy_scope(d,p,s):
 q=d.get('policy_ref',{})
 if (q.get('policy_id'),q.get('policy_version'),q.get('schema_version'))!=(p.get('policy_id'),p.get('policy_version'),p.get('schema_version')) or d.get('scope_manifest_digest')!=s.get('digest'):raise ValidationError('Policy/Scope references stale')
def check_evidence_refs(e0,e1,ia,bpr):
 if e1.get('e0_digest')!=e0.get('digest') or ia.get('e1_digest')!=e1.get('digest') or bpr.get('initial_anchor_receipt_digest')!=ia.get('receipt_digest'):raise ValidationError('E0/E1/Initial Anchor reference mismatch')
def check_ci_evidence(e):
 if e.get('source_kind') in {'GITHUB_ACTIONS_CI','CI_GREEN','DAG_CI'} and e.get('satisfies_predicate') in {'BP-05','BP-06','BP-08','BP-09','BP-11','BP-12','BP-13','BP-15','BP-16','BP-18'}:raise ValidationError('CI cannot prove external factual predicate')
def check_registry_event(p,e):
 check_schema(p,'registry-event-payload-v1.schema.json');check_schema(e,'registry-event-envelope-v1.schema.json')
 if p!=e['event_payload'] or not e['signatures']:raise ValidationError('event payload mismatch or missing detached signature')
 typ=p['event_type'];role=p['signer']['role'];cls=EVENT_CLASS[typ]
 roles={'claimant_assertion_only':{'FOUNDER_CLAIMANT_ASSERTION_ONLY','CLAIMANT_ASSERTION_ONLY'},'third_party_reporter_assertion_only':{'THIRD_PARTY_REPORTER_ASSERTION_ONLY'},'independent_verifier_attestation':{'INDEPENDENT_VERIFIER_ATTESTATION'},'established_authority_decision':{'ESTABLISHED_AUTHORITY_DECISION'},'credential_issuer_or_independent_verifier':{'CREDENTIAL_ISSUER','INDEPENDENT_VERIFIER_ATTESTATION'},'dual_independent_verifier_resolution':{'DUAL_INDEPENDENT_VERIFIER_RESOLUTION'}}
 if role in {'REGISTRY_WRITER','REGISTRY_OPERATOR'} or role not in roles[cls]:raise ValidationError('Registry transport/service or wrong signer role')
 if typ in AUTH and not e.get('authority_basis_ref'):raise ValidationError('authority basis required')
 if typ not in AUTH and 'authority_basis_ref' in e:raise ValidationError('authority basis not expected for non-authority event')
 if typ=='REGISTRY_FORK_RESOLUTION' and len(e['signatures'])!=2:raise ValidationError('fork resolution needs two independent signatures')
 if p['previous_event_digest'] is None and p['sequence']!='1':raise ValidationError('only first event has null predecessor')
def check_chain(events):
 ordered=sorted(events,key=lambda x:int(x['event_payload']['sequence']))
 if not ordered:raise ValidationError('empty Registry chain')
 ids=set();seqs={};prev=None
 for i,e in enumerate(ordered,1):
  p=e['event_payload'];n=int(p['sequence'])
  if n in seqs and seqs[n]!=e['event_digest']:raise ValidationError('conflicting same-sequence Registry heads quarantine')
  seqs[n]=e['event_digest']
  if p['event_id'] in ids or n!=i or p['previous_event_digest']!=prev:raise ValidationError('duplicate ID or broken sequence/predecessor')
  ids.add(p['event_id']);prev=e['event_digest']
 return prev
def check_checkpoint(c,head,seq):
 check_schema(c,'registry-checkpoint-v1.schema.json')
 if c['head_digest']!=head or c['sequence']!=seq:raise ValidationError('checkpoint does not match stream head')
def check_ledger(epr,ledger,privileged):
 if privileged and epr!=ledger:raise ValidationError('EPR/Ledger mismatch blocks privileged action')
def check_bp20_state(status,receipt,recognition):
 if recognition and (not receipt or receipt.get('independently_verified') is not True or recognition.get('created_after_receipt_verification') is not True):raise ValidationError('BP-20 does not establish Final Anchor or authority recognition')
def main():
 a=argparse.ArgumentParser();a.add_argument('--root',type=Path,default=ROOT);root=a.parse_args().root;d=root/'docs/governance/audit-registry/r7-policy-v1.1.0-schema2-negative-tests'
 try:
  raw=(d/'Stagent_R7_Bootstrap_Policy_v1.1.0_Candidate_R2_FROZEN.json').read_bytes();p=strict_loads(raw);m=strict_loads((d/'Stagent_R7_Bootstrap_Policy_v1.1.0_Candidate_R2_Freeze_Metadata.json').read_bytes())
  verify_frozen_hash(raw,m);check_policy(p);check_candidate(m,p);plan=strict_loads((d/'Policy_Conformance_Negative_Test_Plan.json').read_bytes())
  if len(plan['cases'])!=64 or [x['id'] for x in plan['cases']]!=[f'NEG-{i:02d}' for i in range(1,65)]:raise ValidationError('negative cases must be NEG-01..NEG-64')
  print('RESULT=PASS');print('POLICY_BODY_SCHEMA=2');print('PREDICATE_SCHEMA=2');print('PREDICATES=20');print('NEGATIVE_CASES=64');print('POLICY_DIGEST=NOT_COMPUTED');print('JCS_DUAL_IMPLEMENTATION=NOT_VERIFIED');print('ED25519=NOT_VERIFIED');print('EXTERNAL_SOURCES_REGISTRY_ANCHORS=NOT_VERIFIED');return 0
 except Exception as e:print('FAIL:',e,file=sys.stderr);return 1
if __name__=='__main__':raise SystemExit(main())
