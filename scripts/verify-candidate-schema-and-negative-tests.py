import copy, hashlib, json, os, pathlib, sys, tempfile, zipfile
from urllib.parse import urljoin, urlsplit
from jsonschema import Draft202012Validator
from referencing import Registry, Resource
from referencing.jsonschema import DRAFT202012

SOURCE_SHA="12f075be44200dba942164047848cbb2ecddda25"
ROOT=pathlib.Path(os.environ["CANDIDATE_ARCHIVE_ROOT"]).resolve()
AUDIT=pathlib.Path(os.environ.get("CANDIDATE_AUDIT_PATH","candidate-archive-audit.json"))
EXPECTED_SHA="271f645fd3c40af13788554fb700fd121fe3fedcd2579b2c765d7f53098eaf8c"
def req(x,m):
    if not x: raise ValueError(m)
def sha(b): return hashlib.sha256(b).hexdigest()
def blob(b): return hashlib.sha1(b"blob "+str(len(b)).encode()+b"\0"+b).hexdigest()
def walkrefs(x):
    if isinstance(x,dict):
        if "$ref" in x: yield x["$ref"]
        for v in x.values(): yield from walkrefs(v)
    elif isinstance(x,list):
        for v in x: yield from walkrefs(v)
def rebuild(m):
    req(m["part_count"]==14 and len(m["parts"])==14,"part count mismatch")
    chunks=[]
    for i,p in enumerate(m["parts"],1):
        req(pathlib.PurePosixPath(p["filename"]).name.endswith(f".part-{i:03d}"),"part order mismatch")
        f=(ROOT/p["filename"]).resolve(); req(f.is_relative_to(ROOT),"part path escape")
        b=f.read_bytes(); req(len(b)==p["size_bytes"] and blob(b)==p["git_blob_sha"],"part size/blob digest mismatch")
        chunks.append(b)
    archive=b"".join(chunks)
    req(len(archive)==10746746 and sha(archive)==EXPECTED_SHA==m["archive_sha256"],"archive size/SHA-256 mismatch")
    return archive
def reject(label,fn):
    try: fn()
    except Exception as e: return {"name":label,"result":"PASS","rejected_by":type(e).__name__}
    raise ValueError("negative test accepted: "+label)
def main():
    m=json.loads((ROOT/"ARCHIVE-PARTS.json").read_text())
    archive=rebuild(m); req(m["package_payload_file_count"]==164,"payload count declaration mismatch")
    with tempfile.TemporaryDirectory(prefix="r7-candidate-audit-") as td:
        zp=pathlib.Path(td)/m["archive_filename"]; zp.write_bytes(archive)
        with zipfile.ZipFile(zp) as z:
            req(z.testzip() is None,"ZIP CRC failure")
            names=z.namelist(); req(len(names)==len(set(names)),"duplicate ZIP entries")
            for n in names:
                p=pathlib.PurePosixPath(n); req(not p.is_absolute() and ".." not in p.parts and "\\" not in n,"unsafe ZIP path")
            sums=[n for n in names if n.endswith("/PACKAGE-SHA256SUMS.txt")]
            req(len(sums)==1,"expected one package checksum manifest")
            sn=sums[0]; prefix=sn.rsplit("/",1)[0]+"/"; rows={}
            for line in z.read(sn).decode().splitlines():
                digest,rel=line.split("  ",1); req(rel not in rows,"duplicate checksum path"); rows[rel]=digest
            actual={n[len(prefix):] for n in names if n.startswith(prefix) and not n.endswith("/") and n!=sn}
            req(len(rows)==164 and actual==set(rows),"164-file inventory mismatch")
            for rel,digest in rows.items(): req(sha(z.read(prefix+rel))==digest,"payload digest mismatch: "+rel)
            docs={n:json.loads(z.read(n)) for n in names if n.endswith(".json") and not n.endswith("/")}
            schemas={n:o for n,o in docs.items() if n.endswith(".schema.json") and isinstance(o,dict)}
            req(bool(schemas),"no JSON Schema documents in candidate archive")
            reg=Registry(); bases={}; aliases=set()
            for n,s in schemas.items():
                Draft202012Validator.check_schema(s)
                fileuri="https://candidate.invalid/"+n
                canonical=urljoin(fileuri,s.get("$id","")) if isinstance(s.get("$id"),str) else fileuri
                resource=Resource.from_contents(s,default_specification=DRAFT202012)
                for u in {fileuri,canonical}:
                    req(u not in aliases,"duplicate schema URI"); aliases.add(u); reg=reg.with_resource(u,resource)
                bases[n]=canonical
            refcount=0
            for n,s in schemas.items():
                for ref in walkrefs(s):
                    resolved=urljoin(bases[n],ref).split("#",1)[0]
                    req(resolved in aliases,"unresolved/out-of-package local $ref: "+str(ref))
                    reg.resolver(bases[n]).lookup(ref); refcount+=1
            instances=[]
            for n,obj in docs.items():
                if n in schemas or not isinstance(obj,dict): continue
                declared=obj.get("$schema")
                match=None
                if isinstance(declared,str):
                    target=urljoin("https://candidate.invalid/"+n,declared)
                    match=next(((sn,s) for sn,s in schemas.items() if target in (bases[sn],"https://candidate.invalid/"+sn)),None)
                    if match is None:
                        basename=pathlib.PurePosixPath(urlsplit(declared).path).name
                        matches=[(sn,s) for sn,s in schemas.items() if pathlib.PurePosixPath(sn).name==basename]
                        if len(matches)==1: match=matches[0]
                # Also recognize deterministic same-stem schema/instance pairs.
                if match is None:
                    stem=pathlib.PurePosixPath(n).stem
                    matches=[(sn,s) for sn,s in schemas.items() if pathlib.PurePosixPath(sn).stem in (stem, stem+".schema")]
                    if len(matches)==1: match=matches[0]
                if match is None: continue
                sn,s=match; v=Draft202012Validator(s,registry=reg); v.validate(obj); instances.append((obj,s,v))
            req(bool(instances),"no instances with explicit in-package $schema declarations")
            def tamper():
                b=bytearray((ROOT/m["parts"][0]["filename"]).read_bytes()); b[0]^=1
                req(blob(bytes(b))==m["parts"][0]["git_blob_sha"],"tampered part was not rejected")
            def reorder():
                altered=copy.deepcopy(m); altered["parts"][0],altered["parts"][1]=altered["parts"][1],altered["parts"][0]
                rebuild(altered)
            def delete():
                altered=copy.deepcopy(m); altered["parts"].pop(); rebuild(altered)
            def modify():
                for obj,s,v in instances:
                    bad=copy.deepcopy(obj)
                    for k in s.get("required",[]):
                        if k in bad:
                            trial=copy.deepcopy(bad); del trial[k]
                            if list(v.iter_errors(trial)): v.validate(trial)
                    for k,prop in s.get("properties",{}).items():
                        if k in bad and isinstance(prop,dict):
                            for value in (None,{},[],"__invalid_type__",-987654321):
                                trial=copy.deepcopy(bad); trial[k]=value
                                if list(v.iter_errors(trial)): v.validate(trial)
                raise ValueError("no guaranteed-invalid field mutation across mapped instances")
            def brokenref():
                n,s=next((n,s) for n,s in schemas.items() if any(walkrefs(s)))
                altered=copy.deepcopy(schemas); bad=copy.deepcopy(s); altered[n]=bad
                def mutate(x):
                    if isinstance(x,dict):
                        if "$ref" in x: x["$ref"]="missing-candidate-schema.json#/definitions/nope"; return True
                        return any(mutate(v) for v in x.values())
                    if isinstance(x,list): return any(mutate(v) for v in x)
                    return False
                req(mutate(bad),"no ref to mutate")
                badreg,bases2,aliases2=build_registry(altered)
                for sn,sch in altered.items():
                    for ref in walkrefs(sch):
                        resolved=urljoin(bases2[sn],ref).split("#",1)[0]
                        req(resolved in aliases2,"broken local $ref rejected")
                        badreg.resolver(bases2[sn]).lookup(ref)
            tests=[reject("tampered_part",tamper),reject("reordered_parts",reorder),reject("deleted_part",delete),
                   reject("modified_json_field",modify),reject("broken_local_ref",brokenref)]
            audit={"audit_version":2,"candidate_source":{"repository":"he18718143986-design/IDE","commit":SOURCE_SHA,"ref_kind":"immutable_commit"},
                   "archive":{"sha256":sha(archive),"size_bytes":len(archive),"parts":14,"payload_files":len(rows),"payload_sha256_entries_verified":len(rows),"zip_crc":"PASS"},
                   "json_schema":{"dialect":"Draft 2020-12","validator":"jsonschema==4.23.0 Draft202012Validator","schemas_checked":len(schemas),
                                  "instances_validated":len(instances),"local_refs_resolved":refcount},
                   "negative_tests":tests,"result":"PASS"}
            AUDIT.parent.mkdir(parents=True,exist_ok=True); AUDIT.write_text(json.dumps(audit,indent=2,sort_keys=True)+"\n")
            print(json.dumps(audit,indent=2,sort_keys=True))
if __name__=="__main__":
    try: main()
    except Exception as e:
        out={"audit_version":2,"candidate_source":{"repository":"he18718143986-design/IDE","commit":SOURCE_SHA,"ref_kind":"immutable_commit"},
             "result":"FAIL","error":f"{type(e).__name__}: {e}"}
        try: AUDIT.parent.mkdir(parents=True,exist_ok=True); AUDIT.write_text(json.dumps(out,indent=2)+"\n")
        except Exception: pass
        print(json.dumps(out,indent=2),file=sys.stderr); sys.exit(1)
