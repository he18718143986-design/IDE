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
BP18_REQUIRED_COVERAGE={
 'APPEND_ONLY_GOVERNANCE_REGISTER':{'CURRENT_REGISTRY_STREAM_HEAD','SEQUENCE','HEAD_DIGEST','NEWER_DISPUTE_REVOCATION_SUSPENSION_EVENTS','CHECKPOINT_CONSISTENCY'},
 'IDENTITY_AND_SIGNING_CREDENTIAL_STATUS':{'IDENTITY_ATTESTATION_STATUS','SIGNING_KEY_VALIDITY','KEY_REVOCATION_STATUS','KEY_COMPROMISE_STATUS','KEY_REPLACEMENT_STATUS'},
 'ACCOUNT_CONTROL_AND_SECURITY_STATUS':{'CLAIMANT_ACCOUNT_ID_CONSISTENCY','ACCOUNT_SECURITY_SIGNALS','ACCOUNT_SUSPENSION_SIGNALS','ACCOUNT_RECOVERY_SIGNALS','ACCOUNT_COMPROMISE_SIGNALS'},
 'ANCHOR_PROVIDER_AND_TRANSPARENCY_LOG_STATUS':{'PROVIDER_LOG_IDENTITY','SIGNING_KEY_STATUS','LATEST_CHECKPOINT','AVAILABILITY','INCLUSION_STATUS','CONSISTENCY_STATUS','COMPROMISE_REVOCATION_SIGNALS'},
 'SIGNED_DISCLOSURES_AND_CHALLENGE_CHANNELS':{'CLAIMANT_DISCLOSURE','WITNESS_DISCLOSURE','IDENTITY_VERIFIER_DISCLOSURE','CREDENTIAL_VERIFIER_DISCLOSURE','ACCOUNT_VERIFIER_DISCLOSURE','OTHER_EVIDENCE_PRODUCER_DISCLOSURE','SIGNED_REAFFIRMATION'}
}
BP18_MINIMUM_SUBJECTS={
 'APPEND_ONLY_GOVERNANCE_REGISTER':{'claimant','witness','registry'},
 'IDENTITY_AND_SIGNING_CREDENTIAL_STATUS':{'claimant','identity_verifier','credential_verifier'},
 'ACCOUNT_CONTROL_AND_SECURITY_STATUS':{'claimant','account_verifier'},
 'ANCHOR_PROVIDER_AND_TRANSPARENCY_LOG_STATUS':{'anchor_provider'},
 'SIGNED_DISCLOSURES_AND_CHALLENGE_CHANNELS':{'claimant','witness','identity_verifier','credential_verifier','account_verifier','other_evidence_producer'}
}
FORK_ROLE='INDEPENDENT_VERIFIER_ATTESTATION'
TERMINAL_STATE='AUTHORITY_ESTABLISHED_MODEL_B_ASSUMPTION'
TERMINAL_TIME_RULE='AUTHENTICATED_FINAL_ANCHOR_RECEIPT_TIMESTAMP_AFTER_INDEPENDENT_VERIFICATION'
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
 issued,expires=dt(e['issued_at']),dt(e['expires_at'])
 if expires-issued!=timedelta(minutes=15):raise ValidationError('challenge TTL must be 15 minutes')
 supersedes=e['supersedes_challenge_record_ids']
 if len(supersedes)!=len(set(supersedes)) or e['challenge_record_id'] in supersedes:raise ValidationError('invalid challenge supersession list')
def check_comment(p,e,o):
 check_schema(o,'github-issue-comment-observation-v1.schema.json')
 if (o['repository_id'],o['issue_id'],o['issue_number'])!=(e['target_repository_id'],e['target_issue_id'],e['target_issue_number']):raise ValidationError('comment target mismatch')
 if o['user_id']!=p['github_numeric_user_id'] or o['body']!='STAGENT-R7-ACCTV/1 '+e['challenge_payload_digest']:raise ValidationError('comment actor/body mismatch')
 if not dt(e['issued_at'])<=dt(o['created_at'])<=dt(e['expires_at']) or o['updated_at']!=o['created_at'] or o['deleted']:raise ValidationError('comment outside signed window or edited/deleted')
def consume(prior,o,e,revoked_ids=None):
 revoked_ids=set(revoked_ids or [])
 if e['challenge_record_id'] in revoked_ids:raise ValidationError('challenge was superseded/revoked')
 for old in prior:
  if old.get('challenge_record_id')==e['challenge_record_id'] and old.get('comment_id')==o['comment_id'] and old.get('payload_digest')==e['challenge_payload_digest']:return 'IDEMPOTENT_REPEAT_READ'
  if old.get('challenge_record_id')==e['challenge_record_id'] and old.get('payload_digest')==e['challenge_payload_digest']:raise ValidationError('second distinct comment is replay')
 return 'FIRST_CONSUMPTION'
def check_challenge_consumable(envelope,now,consumed=False,revoked=False,superseded=False):
 if consumed or revoked or superseded:raise ValidationError('challenge is already consumed, revoked or superseded')
 current=dt(now)
 if not dt(envelope['issued_at'])<=current<=dt(envelope['expires_at']):raise ValidationError('challenge expired or not yet valid')
def check_challenge_lifecycle(existing,new_payload,new_envelope,now,expected_payload_digest):
 check_payload(new_payload);check_envelope(new_payload,new_envelope,expected_payload_digest)
 current=dt(now);issued=dt(new_envelope['issued_at']);expires=dt(new_envelope['expires_at'])
 if not issued<=current<=expires:raise ValidationError('new challenge is not currently active')
 claim=new_payload['claim_id'];same=[x for x in existing if x.get('claim_id')==claim];ids=[x['challenge_record_id'] for x in same]
 if len(ids)!=len(set(ids)) or new_envelope['challenge_record_id'] in ids:raise ValidationError('duplicate challenge record ID')
 prior_required={'claim_id','challenge_record_id','expires_at','consumed','revoked','superseded','challenge_nonce','policy_digest','scope_manifest_digest','github_numeric_user_id'}
 for old in same:
  if not prior_required.issubset(old):raise ValidationError('prior challenge lifecycle record/context is incomplete')
  if (old['policy_digest'],old['scope_manifest_digest'],old['github_numeric_user_id'])!=(new_payload['policy_digest'],new_payload['scope_manifest_digest'],new_payload['github_numeric_user_id']):
   raise ValidationError('challenge reissue cannot change policy, scope or GitHub account under the same claim ID')
 active={x['challenge_record_id'] for x in same if not x.get('consumed') and not x.get('revoked') and not x.get('superseded') and dt(x['expires_at'])>current}
 declared=set(new_envelope['supersedes_challenge_record_ids'])
 if declared!=active:raise ValidationError('reissue must invalidate every prior active challenge for this claim and no unrelated challenge')
 if new_payload['challenge_nonce'] in {x.get('challenge_nonce') for x in same if x.get('challenge_nonce')}:raise ValidationError('reissued challenge must use a fresh nonce')
 return active
def check_model_selection(policy_node_present,selection_record,e0):
 if policy_node_present and not selection_record:raise ValidationError('DAG Policy node P cannot substitute for MODEL_B_SELECTION_RECORD')
 check_selection(selection_record,e0)
def check_bp18(b,evaluated):
 check_schema(b,'bp18-freshness-v1.schema.json')
 p=b['profile'];first=dt(p['first_query_at']);signed=dt(p['signed_at']);now=dt(evaluated)
 if signed>=first or set(p['source_classes'])!=set(MAX):raise ValidationError('BP-18 profile not pre-signed or five families missing')
 max_uncertainty_ms=max(a['clock_uncertainty_ms'] for a in b['attestations'])
 max_uncertainty=timedelta(milliseconds=max_uncertainty_ms)
 if first-signed<=max_uncertainty:raise ValidationError('BP-18 INCONCLUSIVE: profile signature/query ordering is within clock uncertainty')
 seen=set();sources={};source_identity_keys={};key_identities={};source_class_pairs=set();query_starts=[]
 for a in b['attestations']:
  c=a['source_class'];sid=a['source_id'];seen.add(c);query_starts.append(dt(a['query_started_at']))
  identity=a['source_identity_ref'];fingerprint=a['source_identity_fingerprint']
  if identity in source_identity_keys and source_identity_keys[identity]!=fingerprint:raise ValidationError('BP-18 source identity is bound to conflicting credentials')
  if fingerprint in key_identities and key_identities[fingerprint]!=identity:raise ValidationError('BP-18 source credential is reused under a different identity')
  source_identity_keys[identity]=fingerprint;key_identities[fingerprint]=identity
  contract_classes=set(a['source_contract_classes'])
  if not contract_classes or not contract_classes.issubset(set(MAX)) or c not in contract_classes:raise ValidationError('BP-18 authenticated source contract does not authorize claimed source class')
  stable={k:a[k] for k in ('source_identity_ref','source_identity_fingerprint','source_identity_attestation_ref','source_contract_ref','source_contract_classes','response_digest','trust_basis_ref','query_scope','query_started_at','query_completed_at','source_as_of_at')}
  if sid in sources and sources[sid]!=stable:raise ValidationError('BP-18 reused source_id does not bind the same identity, contract, response and observation')
  sources[sid]=stable
  pair=(sid,c)
  if pair in source_class_pairs:raise ValidationError('BP-18 duplicate source_id/source_class attestation')
  source_class_pairs.add(pair)
  if a['policy_max_age']!=MAX[c]:raise ValidationError('BP-18 verifier relaxed Policy max age')
  qs,qe,asof=dt(a['query_started_at']),dt(a['query_completed_at']),dt(a['source_as_of_at'])
  if qs<first or qs>qe or qe>now or asof>qe:raise ValidationError('BP-18 query times inconsistent')
  uncertainty_ms=a['clock_uncertainty_ms'];uncertainty=timedelta(milliseconds=uncertainty_ms)
  if isinstance(uncertainty_ms,bool) or not isinstance(uncertainty_ms,int) or uncertainty_ms<0:raise ValidationError('BP-18 clock uncertainty must be a non-negative integer')
  if qe-qs<=uncertainty or now-qe<=uncertainty or qe-asof<=uncertainty:
   raise ValidationError('BP-18 INCONCLUSIVE: query/source chronology is within clock uncertainty')
  age=timedelta(minutes=5) if MAX[c]=='PT5M' else timedelta(hours=24)
  observed_age=now-asof
  if observed_age<timedelta(0):raise ValidationError('BP-18 source_as_of_at is in the future')
  if observed_age+uncertainty>age:raise ValidationError('BP-18 INCONCLUSIVE: clock uncertainty can cross freshness boundary or source is stale')
  cov=a['coverage']
  if not cov['complete'] or not cov['covered_subjects'] or cov['uncovered_subjects']:raise ValidationError('BP-18 source coverage incomplete')
  if set(cov['covered_requirements'])!=BP18_REQUIRED_COVERAGE[c]:raise ValidationError('BP-18 minimum source coverage requirements missing or unexpected')
  if not BP18_MINIMUM_SUBJECTS[c].issubset(set(cov['covered_subjects'])):raise ValidationError('BP-18 minimum root-subject coverage missing')
 if seen!=set(MAX):raise ValidationError('BP-18 source family missing')
 if not query_starts or min(query_starts)!=first:raise ValidationError('BP-18 first_query_at does not match earliest source query')
def check_bp18_verdict(status,reason,b,evaluated):
 if status=='PASS':
  if b is None:raise ValidationError('BP-18 PASS requires source bundle')
  check_bp18(b,evaluated)
 if status=='BLOCKED' and reason=='FINAL_ANCHOR_RECEIPT_NOT_YET_CREATED':raise ValidationError('Final Anchor receipt is not a BP-18 precondition')
def check_selection(r,e0):
 req={'selection_record_id','selected_model','decision_source_ref','decision_timestamp','decision_timezone','exact_statement_digest','record_created_at','verifier_or_integrity_reference','integrity_digest'}
 if not isinstance(r,dict) or not req.issubset(r) or r.get('record_id')!='MODEL_B_SELECTION_RECORD' or r.get('selected_model')!='MODEL_B_FOUNDER_GOVERNED_GENESIS':raise ValidationError('Model B Selection Record missing/invalid')
 if r['integrity_digest']!=e0.get('model_selection_record_digest'):raise ValidationError('E0 Selection Record digest mismatch')
def _walk_e1_forbidden(value,path='$'):
 forbidden={
  'ia_payload','ia_payload_digest','initial_anchor_payload','initial_anchor_payload_digest','initial_genesis_anchor_payload','initial_genesis_anchor_payload_digest',
  'initial_anchor_receipt','initial_anchor_receipt_ref','initial_anchor_receipt_digest','initial_anchor_receipt_timestamp','initial_anchor_inclusion_proof',
  'anchor_receipt','anchor_receipt_ref','anchor_receipt_digest','receipt_timestamp','inclusion_proof','anchor_inclusion_proof',
  'ia_receipt_verified','ia_receipt_verified_digest','bpr_pre20','bpr_pre20_digest','terminal_transition_intent','terminal_transition_intent_digest',
  'transition_intent','transition_intent_digest','bp20_result','bp20_result_digest','bpr_final','bpr_final_digest',
  'fa_payload','fa_payload_digest','final_anchor_payload','final_anchor_payload_digest','fa_receipt','fa_receipt_digest',
  'final_anchor_receipt','final_anchor_receipt_ref','final_anchor_receipt_digest','final_anchor_receipt_timestamp','final_anchor_inclusion_proof',
  'fa_receipt_verified','fa_receipt_verified_digest','state_recognition','state_recognition_ref','state_recognition_digest','state_recognition_record'
 }
 compact_forbidden={x.replace('_','') for x in forbidden}
 def normalize(token):
  camel=re.sub(r'([a-z0-9])([A-Z])',r'\1_\2',str(token))
  return re.sub(r'[^a-z0-9]+','_',camel.lower()).strip('_')
 def denied(token):
  norm=normalize(token);compact=norm.replace('_','')
  return any(norm==x or norm.startswith(x+'_') for x in forbidden) or any(compact==x or compact.startswith(x) for x in compact_forbidden)
 if isinstance(value,dict):
  for key,item in value.items():
   if denied(key):raise ValidationError('E1 contains recursively forbidden output at '+path+'.'+str(key))
   _walk_e1_forbidden(item,path+'.'+str(key))
 elif isinstance(value,list):
  for i,item in enumerate(value):_walk_e1_forbidden(item,f'{path}[{i}]')
 elif isinstance(value,str):
  if denied(value):raise ValidationError('E1 contains forbidden node reference at '+path)
def check_e1(e1,ia):
 if not isinstance(e1,dict):raise ValidationError('E1 must be an object')
 _walk_e1_forbidden(e1)
 if 'frozen_at' not in e1 or 'created_at' not in ia:raise ValidationError('E1/Initial Anchor timestamps required')
 if dt(e1['frozen_at'])>=dt(ia['created_at']) or e1.get('retroactive_writeback'):raise ValidationError('E1 violates freeze boundary')
def check_terminal(pre,t,b20,final,fa,receipt=None,recognition=None):
 check_schema(t,'terminal-transition-intent-v1.schema.json')
 intent=t['intent'];td=t['intent_digest']
 if not D.fullmatch(td):raise ValidationError('T external intent digest malformed')
 if {'BP-20','BP-20_RESULT'}&set(pre.get('predicate_ids',[])):raise ValidationError('BPR_PRE20 includes BP20')
 pre_ids=pre.get('predicate_ids',[])
 if len(pre_ids)!=19 or set(pre_ids)!={f'BP-{i:02d}' for i in range(1,20)}:raise ValidationError('BPR_PRE20 must contain BP-01 through BP-19 exactly once')
 if intent['target_state']!=TERMINAL_STATE:raise ValidationError('T target state mismatch')
 if intent['bpr_pre20_digest']!=pre.get('digest'):raise ValidationError('T references wrong BPR_PRE20')
 if not D.fullmatch(pre.get('digest','')) or pre.get('upstream_digests')!=intent['upstream_digests']:raise ValidationError('T upstream digests differ from BPR_PRE20')
 if pre.get('initial_anchor_receipt_digest')!=intent['upstream_digests']['initial_anchor_receipt_digest']:raise ValidationError('T Initial Anchor receipt digest differs from BPR_PRE20')
 if pre.get('claim_id') and pre['claim_id']!=intent['claim_id']:raise ValidationError('T claim differs from BPR_PRE20')
 if pre.get('declaration_version') and pre['declaration_version']!=intent['declaration_version']:raise ValidationError('T declaration version differs from BPR_PRE20')
 if b20.get('bpr_pre20_digest')!=pre.get('digest') or b20.get('transition_digest')!=td or b20.get('status')!='PASS':raise ValidationError('BP20_RESULT must PASS and bind BPR_PRE20 and T digest')
 if b20.get('claim_id')!=intent['claim_id'] or b20.get('declaration_version')!=intent['declaration_version']:raise ValidationError('BP20_RESULT claim/version mismatch')
 final_ids=final.get('predicate_ids',[])
 if len(final_ids)!=20 or set(final_ids)!={f'BP-{i:02d}' for i in range(1,21)}:raise ValidationError('BPR_FINAL must aggregate BP-01 through BP-20 exactly once')
 if final.get('claim_id')!=intent['claim_id'] or final.get('declaration_version')!=intent['declaration_version']:raise ValidationError('BPR_FINAL claim/version mismatch')
 if final.get('bpr_pre20_digest')!=pre.get('digest') or final.get('bp20_result_digest')!=b20.get('digest'):raise ValidationError('BPR_FINAL lacks exact BP20_RESULT')
 if fa.get('bpr_final_digest')!=final.get('digest') or fa.get('transition_digest')!=td or fa.get('final_anchor_request_id')!=intent['final_anchor_request_id'] or fa.get('upstream_digests')!=intent['upstream_digests']:raise ValidationError('Final Anchor payload does not bind BPR_FINAL, T, request ID and all upstream digests')
 if {'receipt','receipt_digest','final_anchor_receipt','final_anchor_receipt_digest'}&set(fa):raise ValidationError('Final Anchor receipt self-reference invalid')
 if recognition:
  if not receipt or receipt.get('independently_verified') is not True or not recognition.get('created_after_receipt_verification'):raise ValidationError('recognition before receipt verification')
  if dt(recognition['created_at'])<dt(receipt['verified_at']):raise ValidationError('state recognition timestamp precedes Final Anchor receipt verification')
def check_policy_scope(d,p,s):
 q=d.get('policy_ref',{})
 if (q.get('policy_id'),q.get('policy_version'),q.get('schema_version'))!=(p.get('policy_id'),p.get('policy_version'),p.get('schema_version')) or d.get('scope_manifest_digest')!=s.get('digest'):raise ValidationError('Policy/Scope references stale')
def check_evidence_refs(e0,e1,ia,bpr):
 if e1.get('e0_digest')!=e0.get('digest') or ia.get('e1_digest')!=e1.get('digest') or bpr.get('initial_anchor_receipt_digest')!=ia.get('receipt_digest'):raise ValidationError('E0/E1/Initial Anchor reference mismatch')
def check_ci_evidence(e):
 if e.get('source_kind') in {'GITHUB_ACTIONS_CI','CI_GREEN','DAG_CI'} and e.get('satisfies_predicate') in {'BP-05','BP-06','BP-08','BP-09','BP-11','BP-12','BP-13','BP-15','BP-16','BP-18'}:raise ValidationError('CI cannot prove external factual predicate')
def check_fork_resolution(e,observed_heads=None,banned_identity_refs=None):
 if observed_heads is None or banned_identity_refs is None or not banned_identity_refs:
  raise ValidationError('fork resolution requires independently observed competing heads and a non-empty disqualification set')
 r=e.get('fork_resolution')
 if not isinstance(r,dict):raise ValidationError('fork resolution payload missing')
 heads=r['competing_branch_heads']
 if len(heads)<2:raise ValidationError('fork resolution must preserve every competing branch head')
 tuples=[(h['stream_id'],h['sequence'],h['head_digest'],h['previous_event_digest']) for h in heads]
 if len(set(tuples))!=len(tuples) or len({h[2] for h in tuples})!=len(tuples):raise ValidationError('duplicate fork branch head')
 if len({h[0] for h in tuples})!=1 or len({h[1] for h in tuples})!=1 or len({h[3] for h in tuples})!=1:raise ValidationError('competing fork heads must share stream, sequence and predecessor')
 observed={(h['stream_id'],h['sequence'],h['head_digest'],h['previous_event_digest']) for h in observed_heads}
 if set(tuples)!=observed:raise ValidationError('fork resolution omits or invents competing branch head')
 preserved={x['head_digest'] for x in r['preserved_branch_refs']}
 if len({x['branch_ref'] for x in r['preserved_branch_refs']})!=len(r['preserved_branch_refs']):raise ValidationError('fork branch references must be unique')
 if preserved!={h[2] for h in tuples} or any(not x['branch_ref'] for x in r['preserved_branch_refs']):raise ValidationError('fork resolution does not preserve every competing branch')
 if len(r['consistency_proof_refs'])<2 or any(not x for x in r['consistency_proof_refs']):raise ValidationError('fork resolution lacks consistency/inclusion evidence')
 if r['canonical_head_digest'] not in preserved:raise ValidationError('canonical fork head must be one of the preserved competing heads')
 sigs=e.get('signatures',[]);identities=[s.get('signer_identity_ref') for s in sigs];keys=[s.get('key_fingerprint') for s in sigs]
 if len(sigs)!=2 or len(set(identities))!=2 or len(set(keys))!=2:raise ValidationError('fork resolution requires two distinct verifier identities and keys')
 if any(s.get('signer_role')!=FORK_ROLE or not s.get('independence_attestation_ref') for s in sigs):raise ValidationError('fork signatures require independent verifier role and attestation references')
 if set(identities)&set(banned_identity_refs):raise ValidationError('fork resolver is claimant/operator/disputed signer/upstream evidence producer')
 if len(set(r['independence_assessment_refs']))!=2 or not set(s.get('independence_attestation_ref') for s in sigs).issubset(set(r['independence_assessment_refs'])):raise ValidationError('fork independence assessment references do not bind both signers')
def check_registry_event(p,e,observed_heads=None,banned_identity_refs=None):
 check_schema(p,'registry-event-payload-v1.schema.json');check_schema(e,'registry-event-envelope-v1.schema.json')
 if p!=e['event_payload'] or not e['signatures']:raise ValidationError('event payload mismatch or missing detached signature')
 pr=p['policy_ref']
 if pr['policy_id']!='STAGENT-R7-BOOTSTRAP-POLICY':raise ValidationError('Registry event Policy ID mismatch')
 pair(pr['policy_version'],pr['schema_version'],pr['predicate_schema_version'])
 typ=p['event_type'];role=p['signer']['role'];cls=EVENT_CLASS[typ]
 roles={'claimant_assertion_only':{'FOUNDER_CLAIMANT_ASSERTION_ONLY','CLAIMANT_ASSERTION_ONLY'},'third_party_reporter_assertion_only':{'THIRD_PARTY_REPORTER_ASSERTION_ONLY'},'independent_verifier_attestation':{'INDEPENDENT_VERIFIER_ATTESTATION'},'established_authority_decision':{'ESTABLISHED_AUTHORITY_DECISION'},'credential_issuer_or_independent_verifier':{'CREDENTIAL_ISSUER','INDEPENDENT_VERIFIER_ATTESTATION'},'dual_independent_verifier_resolution':{'DUAL_INDEPENDENT_VERIFIER_RESOLUTION'}}
 if role in {'REGISTRY_WRITER','REGISTRY_OPERATOR'} or role not in roles[cls]:raise ValidationError('Registry transport/service or wrong signer role')
 if typ in AUTH and not e.get('authority_basis_ref'):raise ValidationError('authority basis required')
 if typ not in AUTH and 'authority_basis_ref' in e:raise ValidationError('authority basis not expected for non-authority event')
 if p['sequence']=='1' and p['previous_event_digest'] is not None:raise ValidationError('first Registry event must have null predecessor')
 if p['sequence']!='1' and p['previous_event_digest'] is None:raise ValidationError('non-first Registry event must name predecessor digest')
 if typ=='REGISTRY_FORK_RESOLUTION':
  if observed_heads is None or banned_identity_refs is None:raise ValidationError('fork resolution requires independently observed competing heads and disqualification set')
  check_fork_resolution(e,observed_heads,banned_identity_refs)
 elif not any(s.get('signer_identity_ref')==p['signer']['identity_ref'] and s.get('key_fingerprint')==p['signer']['key_fingerprint'] for s in e['signatures']):raise ValidationError('Registry event signature identity/key does not bind payload signer')
def check_chain(events,expected_stream_id=None,expected_policy_ref=None,expected_claim_id=None):
 if not events:raise ValidationError('empty Registry chain')
 if expected_stream_id is None or expected_policy_ref is None or expected_claim_id is None:
  raise ValidationError('Registry chain verification requires independently established stream, policy and claim context')
 ordered=sorted(events,key=lambda x:int(x['event_payload']['sequence']))
 ids=set();seqs={};prev=None;context=None
 for i,e in enumerate(ordered,1):
  p=e['event_payload'];n=int(p['sequence']);pr=p['policy_ref']
  check_schema(p,'registry-event-payload-v1.schema.json');check_schema(e,'registry-event-envelope-v1.schema.json')
  if p!=e['event_payload']:raise ValidationError('Registry chain envelope payload mismatch')
  pair(pr['policy_version'],pr['schema_version'],pr['predicate_schema_version'])
  current=(p['registry_id'],p['registry_schema_version'],p['stream_id'],pr['policy_id'],pr['policy_version'],pr['schema_version'],pr['predicate_schema_version'],pr['policy_digest'],p['claim_ref']['claim_id'])
  if context is None:context=current
  elif current!=context:raise ValidationError('Registry chain mixes registry/stream/policy/claim identity')
  if p['stream_id']!=expected_stream_id:raise ValidationError('Registry chain stream_id mismatch')
  if pr!=expected_policy_ref:raise ValidationError('Registry chain policy_ref mismatch')
  if p['claim_ref']['claim_id']!=expected_claim_id:raise ValidationError('Registry chain claim_id mismatch')
  if n in seqs and seqs[n]!=e['event_digest']:raise ValidationError('conflicting same-sequence Registry heads quarantine')
  seqs[n]=e['event_digest']
  if p['event_id'] in ids or n!=i or p['previous_event_digest']!=prev:raise ValidationError('duplicate ID or broken sequence/predecessor')
  ids.add(p['event_id']);prev=e['event_digest']
 return prev
def check_checkpoint(c,head,seq,stream_id=None,now=None,registry_id='STAGENT-R7-POLICY-REGISTRY'):
 check_schema(c,'registry-checkpoint-v1.schema.json')
 if stream_id is None or now is None:raise ValidationError('checkpoint verification requires expected stream_id and trusted evaluation time')
 if c['registry_id']!=registry_id or c['head_digest']!=head or c['sequence']!=seq:raise ValidationError('checkpoint Registry/head/sequence mismatch')
 if c['stream_id']!=stream_id:raise ValidationError('checkpoint stream_id mismatch')
 age=dt(now)-dt(c['timestamp'])
 if age<timedelta(0) or age+timedelta(milliseconds=c['clock_uncertainty_ms'])>timedelta(minutes=5):raise ValidationError('checkpoint stale or clock uncertainty crosses freshness limit')
def check_ledger(epr,ledger,privileged):
 if privileged and epr!=ledger:raise ValidationError('EPR/Ledger mismatch blocks privileged action')
def check_bp20_state(status,receipt,recognition):
 if recognition and (not receipt or receipt.get('independently_verified') is not True or recognition.get('created_after_receipt_verification') is not True):raise ValidationError('BP-20 does not establish Final Anchor or authority recognition')
def main():
 a=argparse.ArgumentParser();a.add_argument('--root',type=Path,default=ROOT);root=a.parse_args().root;d=root/'docs/governance/audit-registry/r7-policy-v1.1.0-schema2-negative-tests'
 try:
  raw=(d/'Stagent_R7_Bootstrap_Policy_v1.1.0_Candidate_R2_FROZEN.json').read_bytes();p=strict_loads(raw);m=strict_loads((d/'Stagent_R7_Bootstrap_Policy_v1.1.0_Candidate_R2_Freeze_Metadata.json').read_bytes())
  verify_frozen_hash(raw,m);check_policy(p);check_candidate(m,p);plan=strict_loads((d/'Policy_Conformance_Negative_Test_Plan.json').read_bytes())
  if len(plan['cases'])!=98 or [x['id'] for x in plan['cases']]!=[f'NEG-{i:02d}' for i in range(1,99)]:raise ValidationError('negative cases must be NEG-01..NEG-98')
  print('RESULT=PASS');print('POLICY_BODY_SCHEMA=2');print('PREDICATE_SCHEMA=2');print('PREDICATES=20');print('NEGATIVE_CASES=98');print('POLICY_DIGEST=NOT_COMPUTED');print('JCS_DUAL_IMPLEMENTATION=NOT_VERIFIED');print('ED25519=NOT_VERIFIED');print('EXTERNAL_SOURCES_REGISTRY_ANCHORS=NOT_VERIFIED');return 0
 except Exception as e:print('FAIL:',e,file=sys.stderr);return 1
if __name__=='__main__':raise SystemExit(main())
