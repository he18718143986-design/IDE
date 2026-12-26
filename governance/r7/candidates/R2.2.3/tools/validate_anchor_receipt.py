#!/usr/bin/env python3
"""Validate Schema 2 Initial/Final Anchor receipt-verification evidence and trust-domain separation."""
from __future__ import annotations
import argparse, json
from pathlib import Path
from typing import Any
from jsonschema import Draft202012Validator, FormatChecker, RefResolver
ROOT=Path(__file__).resolve().parents[1]
SCHEMA_DIR=ROOT/'schemas'
class AnchorReceiptValidationError(ValueError): pass

def _strict_load(path: Path) -> Any:
    def pairs(items):
        out={}
        for key,value in items:
            if key in out: raise AnchorReceiptValidationError(f'duplicate JSON key: {key}')
            out[key]=value
        return out
    return json.loads(path.read_text(encoding='utf-8'),object_pairs_hook=pairs)

def validate_anchor_receipt(event: dict[str,Any]) -> dict[str,Any]:
    schema_name='anchor-receipt-verification.schema.json'
    schema=_strict_load(SCHEMA_DIR/schema_name)
    store={}
    for path in SCHEMA_DIR.glob('*.json'):
        if path.name=='schema-version-matrix.json': continue
        obj=_strict_load(path); store[path.name]=obj
        if isinstance(obj,dict) and '$id' in obj:
            store[obj['$id']]=obj; store[obj['$id']+'#']=obj
    resolver=RefResolver(base_uri=(SCHEMA_DIR/schema_name).as_uri(),referrer=schema,store=store)
    errors=sorted(Draft202012Validator(schema,resolver=resolver,format_checker=FormatChecker()).iter_errors(event),key=lambda e:list(e.absolute_path))
    if errors:
        e=errors[0]; raise AnchorReceiptValidationError(f'Schema 2 rejected anchor verification event at {list(e.absolute_path)}: {e.message}')
    provider=event['provider_administrative_domain'].strip()
    source=event['source_repository_administrative_domain'].strip()
    if not provider or not source or provider==source:
        raise AnchorReceiptValidationError('Anchor provider administrative domain must be distinct from source-repository administrative domain')
    if event['independent_retrieval'] is not True:
        raise AnchorReceiptValidationError('independent_retrieval must be true')
    return {'result':'PASS','anchor_kind':event['anchor_kind'],'independent_retrieval':True,'administrative_domains_distinct':True}

def main()->int:
    parser=argparse.ArgumentParser(description=__doc__); parser.add_argument('record',type=Path); args=parser.parse_args()
    try: result=validate_anchor_receipt(_strict_load(args.record))
    except Exception as exc:
        print(json.dumps({'result':'REJECTED','reason':str(exc)},indent=2)); return 1
    print(json.dumps(result,indent=2)); return 0
if __name__=='__main__': raise SystemExit(main())
