import copy
import hashlib
import json
import os
import pathlib
import sys
import tempfile
import zipfile
from urllib.parse import urljoin

from jsonschema import Draft202012Validator
from referencing import Registry, Resource
from referencing.exceptions import Unresolvable
from referencing.jsonschema import DRAFT202012

SOURCE_SHA = "fa42515a798f4a6bf54b17364a293b09cc1e579f"
ROOT = pathlib.Path(os.environ["CANDIDATE_ARCHIVE_ROOT"]).resolve()
AUDIT = pathlib.Path(os.environ.get("CANDIDATE_AUDIT_PATH", "candidate-archive-audit.json"))
EXPECTED_SHA = "dedfdebfb8ddd51e58f780b81ef3384dd060f008c51126a1382455984efc759c"
DIAGNOSTICS = {}


class CandidateValidationError(Exception):
    """A deliberate rejection produced by a candidate-integrity assertion."""


def req(condition, message):
    if not condition:
        raise CandidateValidationError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def blob(data):
    return hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest()


def walkrefs(value):
    if isinstance(value, dict):
        if "$ref" in value:
            yield value["$ref"]
        for child in value.values():
            yield from walkrefs(child)
    elif isinstance(value, list):
        for child in value:
            yield from walkrefs(child)


def verify_part_bytes(part, data):
    req(len(data) == part["size_bytes"], "part byte count mismatch")
    req(blob(data) == part["git_blob_sha"], "Git blob SHA-1 mismatch")


def rebuild(manifest):
    req(
        manifest["part_count"] == 14 and len(manifest["parts"]) == 14,
        "part count mismatch",
    )
    chunks = []
    for index, part in enumerate(manifest["parts"], 1):
        req(
            pathlib.PurePosixPath(part["filename"]).name.endswith(f".part-{index:03d}"),
            "part order mismatch",
        )
        file_path = (ROOT / part["filename"]).resolve()
        req(file_path.is_relative_to(ROOT), "part path escape")
        data = file_path.read_bytes()
        verify_part_bytes(part, data)
        chunks.append(data)
    archive = b"".join(chunks)
    req(
        len(archive) == 13528825 and sha(archive) == EXPECTED_SHA == manifest["archive_sha256"],
        "archive size/SHA-256 mismatch",
    )
    return archive


def build_registry(schemas):
    registry = Registry()
    bases = {}
    aliases = set()
    for name, schema in schemas.items():
        Draft202012Validator.check_schema(schema)
        file_uri = "https://candidate.invalid/" + name
        canonical = (
            urljoin(file_uri, schema["$id"])
            if isinstance(schema.get("$id"), str)
            else file_uri
        )
        resource = Resource.from_contents(
            schema, default_specification=DRAFT202012
        )
        for uri in {file_uri, canonical}:
            req(uri not in aliases, "duplicate schema URI")
            aliases.add(uri)
            registry = registry.with_resource(uri, resource)
        bases[name] = canonical
    return registry, bases, aliases


def expect_rejection(label, function, expected_reason):
    try:
        function()
    except CandidateValidationError as error:
        actual_reason = str(error)
        if not expected_reason(actual_reason):
            raise AssertionError(
                f"negative test hit an unexpected rejection for {label}: "
                f"{actual_reason}"
            ) from error
        return {
            "name": label,
            "result": "PASS",
            "rejected_by": "candidate-integrity assertion",
            "reason": actual_reason,
            "expected_rejection_matched": True,
        }
    raise AssertionError(f"negative test was accepted: {label}")


def main():
    manifest = json.loads((ROOT / "ARCHIVE-PARTS.json").read_text())
    archive = rebuild(manifest)
    req(
        manifest["package_payload_file_count"] == 159,
        "payload count declaration mismatch",
    )

    with tempfile.TemporaryDirectory(prefix="r7-candidate-audit-") as temp_dir:
        zip_path = pathlib.Path(temp_dir) / manifest["archive_filename"]
        zip_path.write_bytes(archive)
        with zipfile.ZipFile(zip_path) as package:
            req(package.testzip() is None, "ZIP CRC failure")
            names = package.namelist()
            req(len(names) == len(set(names)), "duplicate ZIP entries")
            for name in names:
                item = pathlib.PurePosixPath(name)
                req(
                    not item.is_absolute()
                    and ".." not in item.parts
                    and "\\" not in name,
                    "unsafe ZIP path",
                )

            checksum_files = [
                name for name in names
                if name.endswith("/PACKAGE-SHA256SUMS.txt")
            ]
            req(
                len(checksum_files) == 1,
                "expected one package checksum manifest",
            )
            checksum_name = checksum_files[0]
            prefix = checksum_name.rsplit("/", 1)[0] + "/"
            rows = {}
            for line in package.read(checksum_name).decode().splitlines():
                digest, relative_path = line.split("  ", 1)
                req(relative_path not in rows, "duplicate checksum path")
                rows[relative_path] = digest

            actual = {
                name[len(prefix):]
                for name in names
                if name.startswith(prefix)
                and not name.endswith("/")
                and name != checksum_name
            }
            req(
                len(rows) == 159 and actual == set(rows),
                "159-file inventory mismatch",
            )
            for relative_path, digest in rows.items():
                req(
                    sha(package.read(prefix + relative_path)) == digest,
                    "payload digest mismatch: " + relative_path,
                )

            documents = {
                name: json.loads(package.read(name))
                for name in names
                if name.endswith(".json") and not name.endswith("/")
            }
            schemas = {
                name: obj
                for name, obj in documents.items()
                if name.endswith(".schema.json") and isinstance(obj, dict)
            }
            req(bool(schemas), "no JSON Schema documents in candidate archive")
            registry, bases, aliases = build_registry(schemas)

            # Preserve a factual inventory before attempting any instance mapping.
            # No filename/stem inference is used to establish schema relationships.
            DIAGNOSTICS["json_documents"] = [
                {
                    "path": name,
                    "root_type": type(obj).__name__,
                    "root_keys": sorted(obj) if isinstance(obj, dict) else [],
                    "root_schema": obj.get("$schema") if isinstance(obj, dict) else None,
                    "root_id": obj.get("$id") if isinstance(obj, dict) else None,
                    "refs": list(walkrefs(obj)),
                }
                for name, obj in sorted(documents.items())
            ]
            DIAGNOSTICS["schemas"] = [
                {
                    "path": name,
                    "dialect": schema.get("$schema"),
                    "id": schema.get("$id"),
                    "title": schema.get("title"),
                    "record_type_constraint": schema.get("properties", {}).get("record_type", {}).get("const"),
                    "record_type_enum": schema.get("properties", {}).get("record_type", {}).get("enum"),
                    "document_schema_version_constraint": schema.get("properties", {}).get("document_schema_version", {}).get("const"),
                    "required": schema.get("required", []),
                    "property_contracts": {
                        key: {
                            field: value
                            for field, value in property_schema.items()
                            if field in ("type", "const", "enum", "pattern", "minLength", "maxLength", "minimum", "maximum", "format", "minItems", "maxItems", "items", "properties", "required", "allOf", "anyOf", "oneOf", "$ref")
                        }
                        for key, property_schema in schema.get("properties", {}).items()
                        if isinstance(property_schema, dict)
                    },
                    "root_defs": sorted(schema.get("$defs", {}))
                    if isinstance(schema.get("$defs"), dict)
                    else [],
                    "root_properties": sorted(schema.get("properties", {}))
                    if isinstance(schema.get("properties"), dict)
                    else [],
                    "refs": list(walkrefs(schema)),
                }
                for name, schema in sorted(schemas.items())
            ]

            typed_records = []
            def collect_typed_records(value, source_path, pointer=""):
                if isinstance(value, dict):
                    record_type = value.get("record_type")
                    if isinstance(record_type, str):
                        typed_records.append({
                            "source_path": source_path,
                            "json_pointer": pointer or "/",
                            "record_type": record_type,
                            "document_schema_version": value.get("document_schema_version"),
                            "policy_version": value.get("policy_version"),
                            "predicate_schema_version": value.get("predicate_schema_version"),
                            "keys": sorted(value),
                        })
                    for key, child in value.items():
                        escaped = str(key).replace("~", "~0").replace("/", "~1")
                        collect_typed_records(child, source_path, pointer + "/" + escaped)
                elif isinstance(value, list):
                    for index, child in enumerate(value):
                        collect_typed_records(child, source_path, pointer + "/" + str(index))

            for source_path, document in sorted(documents.items()):
                if source_path not in schemas:
                    collect_typed_records(document, source_path)
            DIAGNOSTICS["typed_record_instances"] = typed_records
            DIAGNOSTICS["document_metadata"] = [
                {
                    "path": name,
                    **{
                        key: obj[key]
                        for key in (
                            "document_type",
                            "document_schema_version",
                            "schema_version",
                            "schema",
                            "schema_pair",
                            "record_type",
                            "type",
                            "policy_id",
                            "policy_version",
                            "predicate_schema_version",
                        )
                        if key in obj
                    },
                }
                for name, obj in sorted(documents.items())
                if isinstance(obj, dict)
            ]
            for name, obj in documents.items():
                if name.endswith("/policy/Policy-v1.1.0-Candidate-R2.2.5.json"):
                    DIAGNOSTICS["policy_record_schema_catalog"] = obj.get(
                        "record_schema_catalog"
                    )
                    DIAGNOSTICS["policy_schema_version"] = obj.get("schema_version")
                if name.endswith("/schemas/schema-version-matrix.json"):
                    DIAGNOSTICS["schema_version_matrix"] = obj
                if name.endswith("/tests/negative-test-specification.json"):
                    DIAGNOSTICS["negative_test_specification"] = obj

            ref_count = 0
            for name, schema in schemas.items():
                for reference in walkrefs(schema):
                    resolved = urljoin(bases[name], reference).split("#", 1)[0]
                    req(
                        resolved in aliases,
                        "unresolved/out-of-package local $ref: " + str(reference),
                    )
                    registry.resolver(bases[name]).lookup(reference)
                    ref_count += 1


            def tamper():
                data = bytearray(
                    (ROOT / manifest["parts"][0]["filename"]).read_bytes()
                )
                data[0] ^= 1
                verify_part_bytes(manifest["parts"][0], bytes(data))

            def reorder():
                altered = copy.deepcopy(manifest)
                altered["parts"][0], altered["parts"][1] = (
                    altered["parts"][1],
                    altered["parts"][0],
                )
                rebuild(altered)

            def delete():
                altered = copy.deepcopy(manifest)
                altered["parts"].pop()
                rebuild(altered)

            def modify():
                # Read the exact instance-to-schema declarations from the real candidate ZIP.
                # Do not depend on the later Policy catalog pass or on inferred filenames.
                map_path = prefix + "records/record-schema-instance-map.json"
                req(map_path in documents, "record-schema-instance-map.json is missing")
                declarations = documents[map_path].get("actual_record_instances")
                req(
                    isinstance(declarations, list) and len(declarations) == 2,
                    "expected exactly two explicitly mapped real candidate records",
                )
                mapped_instances = []
                for declaration in declarations:
                    instance_path = declaration["instance_path"]
                    schema_path = declaration["schema_path"]
                    source_name = prefix + instance_path
                    schema_name = prefix + schema_path
                    req(source_name in documents, "mapped record instance is absent: " + instance_path)
                    req(schema_name in schemas, "mapped record Schema is absent: " + schema_path)
                    source_obj = documents[source_name]
                    schema = schemas[schema_name]
                    req(
                        source_obj.get("record_type") == declaration["record_type"],
                        "mapped record_type differs from record-schema-instance-map: " + instance_path,
                    )
                    validator = Draft202012Validator(schema, registry=registry)
                    validator.validate(source_obj)
                    mapped_instances.append((source_name, source_obj, schema_path, schema, validator))

                # Mutate a field on a positively validated real record and require the
                # Draft202012Validator itself—not package checksum verification—to reject it.
                for source_name, source_obj, schema_path, schema, validator in mapped_instances:
                    for field in schema.get("required", []):
                        if field in source_obj:
                            mutated = copy.deepcopy(source_obj)
                            del mutated[field]
                            errors = list(validator.iter_errors(mutated))
                            if errors:
                                DIAGNOSTICS["modified_json_field_negative"] = {
                                    "instance_path": source_name[len(prefix):],
                                    "schema_path": schema_path,
                                    "field": field,
                                    "mutation": "remove_required_property",
                                    "rejected_by": "Draft202012Validator",
                                    "error": errors[0].message,
                                }
                                raise CandidateValidationError(
                                    "Draft 2020-12 validator rejected modified instance "
                                    f"field {field!r} in {source_name}: {errors[0].message}"
                                )

                    for field, property_schema in schema.get("properties", {}).items():
                        if field not in source_obj or not isinstance(property_schema, dict):
                            continue
                        for bad_value in (None, {}, [], "__R7_NEGATIVE_TEST_MUTATION__", -987654321):
                            if bad_value == source_obj[field]:
                                continue
                            mutated = copy.deepcopy(source_obj)
                            mutated[field] = bad_value
                            errors = list(validator.iter_errors(mutated))
                            if errors:
                                DIAGNOSTICS["modified_json_field_negative"] = {
                                    "instance_path": source_name[len(prefix):],
                                    "schema_path": schema_path,
                                    "field": field,
                                    "mutation": "replace_with_schema-invalid_value",
                                    "rejected_by": "Draft202012Validator",
                                    "error": errors[0].message,
                                }
                                raise CandidateValidationError(
                                    "Draft 2020-12 validator rejected modified instance "
                                    f"field {field!r} in {source_name}: {errors[0].message}"
                                )

                raise AssertionError(
                    "could not produce a schema-invalid mutation from either mapped real record"
                )

            def broken_ref():
                schema_name, original = next(
                    (name, schema)
                    for name, schema in schemas.items()
                    if any(walkrefs(schema))
                )
                altered = copy.deepcopy(schemas)
                mutated_schema = copy.deepcopy(original)
                altered[schema_name] = mutated_schema

                def mutate(value):
                    if isinstance(value, dict):
                        if "$ref" in value:
                            value["$ref"] = (
                                "https://candidate.invalid/"
                                "missing-candidate-schema.json#/definitions/nope"
                            )
                            return True
                        for child in value.values():
                            if mutate(child):
                                return True
                    elif isinstance(value, list):
                        for child in value:
                            if mutate(child):
                                return True
                    return False

                req(mutate(mutated_schema), "no $ref available to mutate")
                bad_registry, bad_bases, _ = build_registry(altered)
                broken_reference = next(
                    reference
                    for reference in walkrefs(mutated_schema)
                    if "missing-candidate-schema.json" in reference
                )
                try:
                    bad_registry.resolver(bad_bases[schema_name]).lookup(
                        broken_reference
                    )
                except Unresolvable as error:
                    raise CandidateValidationError(
                        f"referencing rejected broken local $ref: {error}"
                    ) from error
                raise AssertionError(
                    "registry unexpectedly resolved deliberately broken local $ref"
                )

            negative_cases = [
                (
                    "tampered_part",
                    tamper,
                    lambda reason: reason == "Git blob SHA-1 mismatch",
                ),
                (
                    "reordered_parts",
                    reorder,
                    lambda reason: reason == "part order mismatch",
                ),
                (
                    "deleted_part",
                    delete,
                    lambda reason: reason == "part count mismatch",
                ),
                (
                    "modified_json_field",
                    modify,
                    lambda reason: reason.startswith(
                        "Draft 2020-12 validator rejected modified instance field "
                    ),
                ),
                (
                    "broken_local_ref",
                    broken_ref,
                    lambda reason: reason.startswith(
                        "referencing rejected broken local $ref:"
                    ),
                ),
            ]
            negative_tests = []
            for label, test_function, expected_reason in negative_cases:
                try:
                    negative_tests.append(
                        expect_rejection(label, test_function, expected_reason)
                    )
                except Exception as error:
                    negative_tests.append(
                        {
                            "name": label,
                            "result": "FAIL",
                            "error_type": type(error).__name__,
                            "reason": str(error),
                        }
                    )
            DIAGNOSTICS["negative_tests"] = negative_tests
            DIAGNOSTICS["negative_test_sample_sources"] = {
                "tampered_part": {
                    "kind": "immutable_candidate_archive_part",
                    "path": manifest["parts"][0]["filename"],
                },
                "reordered_parts": {
                    "kind": "immutable_candidate_archive_manifest",
                    "path": "ARCHIVE-PARTS.json",
                },
                "deleted_part": {
                    "kind": "immutable_candidate_archive_manifest",
                    "path": "ARCHIVE-PARTS.json",
                },
                "modified_json_field": {
                    "kind": "schema_bound_candidate_record_instance",
                    **DIAGNOSTICS.get("modified_json_field_negative", {}),
                },
                "broken_local_ref": {
                    "kind": "copied_candidate_schema_with_deliberately_broken_ref",
                    "source": "in-package schema document",
                },
            }
            failed_negative_tests = [
                item for item in negative_tests if item["result"] != "PASS"
            ]
            if failed_negative_tests:
                raise AssertionError(
                    "negative tests did not all pass: "
                    + json.dumps(failed_negative_tests, sort_keys=True)
                )

            policy_documents = [
                (name, obj)
                for name, obj in documents.items()
                if name.endswith("/policy/Policy-v1.1.0-Candidate-R2.2.5.json")
            ]
            req(
                len(policy_documents) == 1,
                "expected exactly one authoritative candidate policy document",
            )
            policy_path, policy = policy_documents[0]
            catalog = policy.get("record_schema_catalog")
            catalog_entries = catalog.get("schemas") if isinstance(catalog, dict) else None
            req(
                isinstance(catalog_entries, list) and bool(catalog_entries),
                "policy record_schema_catalog.schemas is missing or empty",
            )
            package_directory = policy_path.rsplit("/", 1)[0].rsplit("/", 1)[0]
            schema_directory = package_directory + "/schemas/"
            catalog_schema_paths = []
            schemas_by_record_type = {}
            for catalog_entry in catalog_entries:
                req(
                    isinstance(catalog_entry, str) and bool(catalog_entry),
                    "record_schema_catalog contains a non-string schema entry",
                )
                schema_path = schema_directory + catalog_entry
                req(
                    schema_path in documents,
                    "catalogued schema document is missing: " + schema_path,
                )
                catalog_schema_paths.append(schema_path)
                if not catalog_entry.endswith(".schema.json"):
                    continue
                schema = schemas.get(schema_path)
                req(
                    isinstance(schema, dict),
                    "catalogued JSON Schema is not a valid object: " + schema_path,
                )
                record_type = (
                    schema.get("properties", {})
                    .get("record_type", {})
                    .get("const")
                )
                if not isinstance(record_type, str):
                    continue
                req(
                    record_type not in schemas_by_record_type,
                    "duplicate record_type across catalogued schemas: " + record_type,
                )
                schemas_by_record_type[record_type] = (schema_path, schema)

            # R2.2.6 binds the Policy's 25 record_type mappings to an explicit instance inventory.
            instance_map_path = package_directory + "/records/record-schema-instance-map.json"
            req(instance_map_path in documents, "R2.2.6 record-schema-instance-map.json is missing")
            instance_map = documents[instance_map_path]
            req(instance_map.get("candidate_revision") == "R2.2.6", "record instance map candidate revision mismatch")
            req(instance_map.get("policy_version") == policy.get("policy_version") == "1.1.0", "record instance map Policy version mismatch")
            req(instance_map.get("document_schema_version") == "2" and instance_map.get("predicate_schema_version") == "2", "record instance map Schema 2/2 mismatch")
            req(instance_map.get("parent_source_commit") == "12f075be44200dba942164047848cbb2ecddda25", "record instance map parent source SHA mismatch")
            declared_mappings = {}
            for mapping in instance_map.get("schema_record_type_mappings", []):
                record_type = mapping.get("record_type")
                schema_rel = mapping.get("schema_path")
                req(isinstance(record_type, str) and isinstance(schema_rel, str), "malformed record_type mapping entry")
                req(record_type not in declared_mappings, "duplicate record_type in instance map")
                declared_mappings[record_type] = schema_rel
            actual_mappings = {record_type: schema_path[len(package_directory) + 1:] for record_type, (schema_path, _) in schemas_by_record_type.items()}
            req(instance_map.get("schema_record_type_mapping_count") == 25, "instance map must list 25 Schema record_type mappings")
            req(len(declared_mappings) == 25 and declared_mappings == actual_mappings, "instance map differs from Policy Schema catalog")

            version_matrix_documents = [
                obj
                for name, obj in documents.items()
                if name.endswith("/schemas/schema-version-matrix.json")
            ]
            req(
                len(version_matrix_documents) == 1,
                "expected exactly one schema-version-matrix document",
            )
            version_matrix = version_matrix_documents[0]
            candidate_pairs = [
                item
                for item in version_matrix.get("supported_pairs", [])
                if item.get("status") == "CANDIDATE_R2_2_6"
            ]
            req(
                len(candidate_pairs) == 1,
                "schema-version-matrix must declare exactly one R2.2.5 candidate pair",
            )
            candidate_pair = candidate_pairs[0]
            req(
                catalog.get("document_schema_version")
                == candidate_pair.get("document_schema_version")
                and catalog.get("predicate_schema_version")
                == candidate_pair.get("predicate_schema_version"),
                "policy schema catalog disagrees with candidate schema-version-matrix pair",
            )
            req(
                candidate_pair.get("policy_version") == policy.get("policy_version"),
                "policy version disagrees with candidate schema-version-matrix pair",
            )

            instances = []
            unmapped_record_types = []
            for name, obj in documents.items():
                if name in schemas or not isinstance(obj, dict):
                    continue
                record_type = obj.get("record_type")
                if not isinstance(record_type, str):
                    continue
                mapping_entry = schemas_by_record_type.get(record_type)
                if mapping_entry is None:
                    unmapped_record_types.append(
                        {"path": name, "record_type": record_type}
                    )
                    continue
                schema_path, schema = mapping_entry
                validator = Draft202012Validator(schema, registry=registry)
                validator.validate(obj)
                instances.append((name, obj, schema_path, schema, validator))
            DIAGNOSTICS["schema_catalog"] = {
                "policy_path": policy_path,
                "catalogued_schema_paths": catalog_schema_paths,
                "record_type_mappings": {
                    record_type: schema_path
                    for record_type, (schema_path, _) in sorted(
                        schemas_by_record_type.items()
                    )
                },
                "candidate_schema_pair": candidate_pair,
            }
            DIAGNOSTICS["unmapped_record_types"] = unmapped_record_types
            DIAGNOSTICS["schema_bound_instances"] = [
                {
                    "path": name,
                    "record_type": obj["record_type"],
                    "schema_path": schema_path,
                    "schema_id": schema.get("$id"),
                }
                for name, obj, schema_path, schema, _ in instances
            ]


            actual_declarations = instance_map.get("actual_record_instances")
            req(isinstance(actual_declarations, list) and len(actual_declarations) == 2, "R2.2.6 must declare exactly two actual Schema-bound instances")
            declared_paths = set()
            declared_types = set()
            for declaration in actual_declarations:
                relative_path = declaration.get("instance_path")
                record_type = declaration.get("record_type")
                schema_rel = declaration.get("schema_path")
                req(isinstance(relative_path, str) and isinstance(record_type, str) and isinstance(schema_rel, str), "malformed actual record instance declaration")
                req(relative_path not in declared_paths and record_type not in declared_types, "duplicate actual record instance path or type")
                declared_paths.add(relative_path)
                declared_types.add(record_type)
                record_path = package_directory + "/" + relative_path
                req(record_path in documents, "declared actual Schema-bound instance is absent: " + relative_path)
                record_obj = documents[record_path]
                req(isinstance(record_obj, dict) and record_obj.get("record_type") == record_type, "instance record_type does not match map: " + relative_path)
                mapping_entry = schemas_by_record_type.get(record_type)
                req(mapping_entry is not None, "actual record_type has no Policy Schema mapping: " + record_type)
                actual_schema_path, actual_schema = mapping_entry
                req(actual_schema_path[len(package_directory) + 1:] == schema_rel, "instance Schema path differs from Policy catalog: " + relative_path)
                req(sha(package.read(record_path)) == declaration.get("instance_sha256"), "instance SHA-256 differs from record map: " + relative_path)
                Draft202012Validator(actual_schema, registry=registry).validate(record_obj)
            observed_instances = {name[len(package_directory) + 1:]: obj["record_type"] for name, obj, _, _, _ in instances}
            declared_instance_set = {item["instance_path"]: item["record_type"] for item in actual_declarations}
            req(len(instances) == 2 and observed_instances == declared_instance_set, "archive Schema-bound records differ from the exact instance map")
            not_instantiated = instance_map.get("not_instantiated_record_types")
            req(isinstance(not_instantiated, list) and len(not_instantiated) == 23, "R2.2.6 must explicitly account for 23 uninstantiated record types")
            not_instantiated_types = {item.get("record_type") for item in not_instantiated}
            req(len(not_instantiated_types) == 23 and not_instantiated_types == set(schemas_by_record_type) - declared_types, "uninstantiated record list does not exactly cover remaining Schema mappings")
            historical = instance_map.get("historical_unmapped_records_excluded")
            req(isinstance(historical, list) and len(historical) == 1 and all(item.get("record_type") not in schemas_by_record_type for item in historical), "historical unmapped lineage record must be explicitly excluded")
            scope_record = documents[package_directory + "/records/project-governance-scope-manifest.json"]
            req(scope_record.get("default") == "DENY" and scope_record.get("resources") == [], "scope manifest must remain DENY with zero included resources")
            selection_record = documents[package_directory + "/records/model-b-selection-record.json"]
            req(selection_record.get("selected_model") == "MODEL_B_FOUNDER_GOVERNED_GENESIS" and selection_record.get("identity_or_authority_claim") is False, "Model B record must not claim identity or authority")
            req(selection_record.get("decision_time_precision") == "DATE_ONLY_NORMALIZED_TO_UTC_START_OF_DAY", "selection source time precision must remain date-only")
            DIAGNOSTICS["record_schema_instance_map"] = {"path":instance_map_path,"schema_record_type_mapping_count":len(declared_mappings),"actual_schema_bound_instances":[{"record_type":item["record_type"],"instance_path":item["instance_path"],"schema_path":item["schema_path"],"instance_sha256":item["instance_sha256"]} for item in actual_declarations],"not_instantiated_record_types":len(not_instantiated),"historical_unmapped_records_excluded":historical,"result":"PASS"}

            req(bool(instances), "zero schema-bound instances; refusing candidate validation PASS")


            audit = {
                "audit_version": 3,
                "candidate_revision": "R2.2.6",
                "candidate_source": {
                    "repository": "he18718143986-design/IDE",
                    "commit": SOURCE_SHA,
                    "ref_kind": "immutable_commit",
                    "archive_distribution_commit": os.environ.get(
                        "CANDIDATE_ARCHIVE_COMMIT"
                    ),
                    "archive_distribution_ref_kind": "immutable_commit",
                },
                "archive": {
                    "sha256": sha(archive),
                    "size_bytes": len(archive),
                    "parts": 14,
                    "payload_files": len(rows),
                    "payload_sha256_entries_verified": len(rows),
                    "zip_crc": "PASS",
                },
                "json_schema": {
                    "dialect": "Draft 2020-12",
                    "validator": "jsonschema==4.23.0 Draft202012Validator",
                    "schemas_checked": len(schemas),
                    "instances_validated": len(instances),
                    "record_type_mappings": len(schemas_by_record_type),
                    "record_schema_instance_map": DIAGNOSTICS["record_schema_instance_map"],
                    "local_refs_resolved": ref_count,
                },
                "negative_tests": negative_tests,
                "result": "PASS",
            }
            AUDIT.parent.mkdir(parents=True, exist_ok=True)
            AUDIT.write_text(
                json.dumps(audit, indent=2, sort_keys=True) + "\n"
            )
            print(json.dumps(audit, indent=2, sort_keys=True))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        failure = {
            "audit_version": 3,
            "candidate_revision": "R2.2.6",
            "candidate_structure": DIAGNOSTICS,
            "candidate_source": {
                "repository": "he18718143986-design/IDE",
                "commit": SOURCE_SHA,
                "ref_kind": "immutable_commit",
                "archive_distribution_commit": os.environ.get(
                    "CANDIDATE_ARCHIVE_COMMIT"
                ),
                "archive_distribution_ref_kind": "immutable_commit",
            },
            "result": "FAIL",
            "error": f"{type(error).__name__}: {error}",
        }
        try:
            AUDIT.parent.mkdir(parents=True, exist_ok=True)
            AUDIT.write_text(json.dumps(failure, indent=2) + "\n")
        except Exception:
            pass
        print(json.dumps(failure, indent=2), file=sys.stderr)
        sys.exit(1)
