"""Schema-valid positive and targeted mutation tests for Anchor receipt verification."""
from __future__ import annotations
import copy, pathlib, sys, unittest
ROOT=pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'tools')); sys.path.insert(0,str(ROOT/'tests'))
import test_crosswalk_schema_contracts as fixtures
from validate_anchor_receipt import AnchorReceiptValidationError, validate_anchor_receipt
from jsonschema import Draft202012Validator, FormatChecker, RefResolver
SCHEMA_DIR=ROOT/'schemas'
def schema_validator():
 schema=fixtures.SCHEMAS['anchor-receipt-verification.schema.json']
 return fixtures.VALIDATORS['anchor-receipt-verification.schema.json']
class AnchorReceiptContractTests(unittest.TestCase):
 def baseline(self):
  value=copy.deepcopy(fixtures.FIXTURES['anchor-receipt-verification.schema.json'])
  value['provider_administrative_domain']='independent-timestamp-service-admin'
  value['source_repository_administrative_domain']='github-source-repository-admin'
  self.assertEqual([],list(schema_validator().iter_errors(value)))
  self.assertEqual('PASS',validate_anchor_receipt(value)['result'])
  return value
 def test_initial_positive_anchor_receipt_fixture_passes(self):
  value=self.baseline(); value['anchor_kind']='INITIAL_GENESIS'
  self.assertEqual('PASS',validate_anchor_receipt(value)['result'])
 def test_final_positive_anchor_receipt_fixture_passes(self):
  value=self.baseline(); value['anchor_kind']='FINAL_ESTABLISHMENT'
  self.assertEqual('PASS',validate_anchor_receipt(value)['result'])
 def test_identical_actual_administrative_domains_rejected(self):
  value=self.baseline(); value['provider_administrative_domain']=value['source_repository_administrative_domain']
  self.assertEqual([],list(schema_validator().iter_errors(value)))
  with self.assertRaises(AnchorReceiptValidationError): validate_anchor_receipt(value)
if __name__=='__main__': unittest.main()
