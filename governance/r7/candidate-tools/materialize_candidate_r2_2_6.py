#!/usr/bin/env python3
"""Deterministically materialize R2.2.6 from the immutable R2.2.5 archive and a SHA-pinned overlay."""
from __future__ import annotations
import argparse, base64, hashlib, io, json, os, tarfile, zipfile
from pathlib import Path, PurePosixPath

PARENT_SHA = "271f645fd3c40af13788554fb700fd121fe3fedcd2579b2c765d7f53098eaf8c"
PARENT_SIZE = 10746746
OUTPUT_SHA = "dedfdebfb8ddd51e58f780b81ef3384dd060f008c51126a1382455984efc759c"
OUTPUT_SIZE = 13528825
PARENT_COMMIT = "12f075be44200dba942164047848cbb2ecddda25"
ZIP_TIME = (2026, 12, 27, 0, 0, 0)
PART_BYTES = 1000000

def sha(data):
    return hashlib.sha256(data).hexdigest()

def git_blob_sha(data):
    return hashlib.sha1(f"blob {len(data)}\0".encode("ascii") + data).hexdigest()

def strict_json(data, label):
    def pairs(items):
        result = {}
        for key, value in items:
            if key in result:
                raise ValueError(f"duplicate JSON key {key!r} in {label}")
            result[key] = value
        return result
    if data.startswith(b"\xef\xbb\xbf"):
        raise ValueError(f"UTF-8 BOM forbidden in {label}")
    return json.loads(data.decode("utf-8", "strict"), object_pairs_hook=pairs)

def safe_path(value):
    path = PurePosixPath(value)
    if path.is_absolute() or not path.parts or ".." in path.parts or "\\" in value or path.as_posix() != value:
        raise ValueError(f"unsafe/non-canonical path: {value}")
    return value

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--parent-distribution", required=True)
    parser.add_argument("--candidate-source", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--source-sha", required=True)
    args = parser.parse_args()
    parent = Path(args.parent_distribution).resolve()
    source = Path(args.candidate_source).resolve()
    output = Path(args.output).resolve()
    manifest = strict_json((source / "CANDIDATE-SOURCE-MANIFEST.json").read_bytes(), "CANDIDATE-SOURCE-MANIFEST.json")
    if manifest.get("candidate_revision") != "R2.2.6" or manifest.get("parent_source_commit") != PARENT_COMMIT:
        raise ValueError("candidate or fixed-parent identity mismatch")
    if manifest.get("repository") != "he18718143986-design/IDE" or manifest.get("candidate_source_branch") != "r7/candidate-r2.2.6-real-record-instances":
        raise ValueError("candidate source repository/branch mismatch")
    if args.source_sha != os.environ.get("CANDIDATE_SOURCE_SHA", args.source_sha):
        raise ValueError("candidate source SHA environment binding mismatch")

    # The fixed parent commit stores the archive as 14 ordered Git blobs, not a prebuilt ZIP.
    # Validate the archive-part manifest and each Git blob before concatenating.
    parts_manifest_path = parent / "ARCHIVE-PARTS.json"
    parts_manifest = strict_json(parts_manifest_path.read_bytes(), "R2.2.5 ARCHIVE-PARTS.json")
    if (
        parts_manifest.get("archive_filename") != manifest["parent_archive_filename"]
        or parts_manifest.get("archive_size_bytes") != PARENT_SIZE
        or parts_manifest.get("archive_sha256") != PARENT_SHA
        or parts_manifest.get("package_payload_file_count") != 164
        or parts_manifest.get("part_count") != 14
        or len(parts_manifest.get("parts", [])) != 14
    ):
        raise ValueError("immutable R2.2.5 archive-part manifest identity/count mismatch")
    parent_fragments = []
    for index, part in enumerate(parts_manifest["parts"], 1):
        rel = safe_path(part["filename"])
        expected_suffix = f".part-{index:03d}"
        if not PurePosixPath(rel).name.endswith(expected_suffix):
            raise ValueError("immutable R2.2.5 archive part order mismatch")
        part_bytes = (parent / rel).read_bytes()
        if len(part_bytes) != part["size_bytes"] or git_blob_sha(part_bytes) != part["git_blob_sha"]:
            raise ValueError(f"immutable R2.2.5 Git blob SHA-1/size mismatch: {rel}")
        parent_fragments.append(part_bytes)
    parent_archive = b"".join(parent_fragments)
    if len(parent_archive) != PARENT_SIZE or len(parent_archive) != manifest["parent_archive_size_bytes"] or sha(parent_archive) != PARENT_SHA or sha(parent_archive) != manifest["parent_archive_sha256"] or sha(parent_archive) != parts_manifest["archive_sha256"]:
        raise ValueError("immutable R2.2.5 reassembled archive size/SHA-256 mismatch")
    with zipfile.ZipFile(io.BytesIO(parent_archive)) as archive:
        if archive.testzip() is not None:
            raise ValueError("parent ZIP CRC failure")
        names = archive.namelist()
        checksum_paths = [name for name in names if name.endswith("/PACKAGE-SHA256SUMS.txt")]
        if len(names) != len(set(names)) or len(checksum_paths) != 1:
            raise ValueError("parent ZIP duplicate entries or ambiguous checksum manifest")
        checksum_path = checksum_paths[0]
        prefix = checksum_path.rsplit("/", 1)[0] + "/"
        rows = {}
        for line in archive.read(checksum_path).decode("ascii").splitlines():
            digest, rel = line.split("  ", 1)
            safe_path(rel)
            if rel in rows or len(digest) != 64:
                raise ValueError("duplicate or malformed parent checksum row")
            rows[rel] = digest
        actual_paths = {name[len(prefix):] for name in names if name.startswith(prefix) and name != checksum_path and not name.endswith("/")}
        if len(rows) != 164 or actual_paths != set(rows):
            raise ValueError("immutable parent payload inventory mismatch")
        payload = {}
        for rel, digest in rows.items():
            data = archive.read(prefix + rel)
            if sha(data) != digest:
                raise ValueError(f"parent file checksum mismatch: {rel}")
            payload[rel] = data

    transient = [path for path in payload if "/__pycache__/" in "/" + path or path.endswith(".pyc")]
    if len(transient) != manifest.get("excluded_transient_artifact_count") or manifest.get("excluded_transient_artifact_patterns") != ["**/__pycache__/**", "**/*.pyc"]:
        raise ValueError("transient artifact exclusion inventory mismatch")
    for path in transient:
        del payload[path]

    if manifest.get("overlay_archive_encoding") != "BASE64_CHUNK_CONCATENATION":
        raise ValueError("unsupported overlay archive encoding")
    fragments = []
    chunks = manifest.get("overlay_chunks", [])
    for chunk in chunks:
        rel = safe_path(chunk["path"])
        data = (source / rel).read_bytes()
        if len(data) != chunk["characters"] or sha(data) != chunk["sha256"]:
            raise ValueError(f"overlay chunk integrity mismatch: {rel}")
        if any(byte not in b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=" for byte in data):
            raise ValueError(f"invalid base64 character in {rel}")
        fragments.append(data)
    overlay = base64.b64decode(b"".join(fragments), validate=True)
    if len(overlay) != manifest["overlay_archive_size_bytes"] or sha(overlay) != manifest["overlay_archive_sha256"]:
        raise ValueError("overlay TAR size/SHA mismatch")

    declared = {entry["path"]: entry["sha256"] for entry in manifest["overlay_files"]}
    if len(declared) != manifest["overlay_file_count"]:
        raise ValueError("overlay file count mismatch")
    with tarfile.open(fileobj=io.BytesIO(overlay), mode="r:gz") as tar:
        members = tar.getmembers()
        if len(members) != len(declared) or any(not member.isfile() for member in members):
            raise ValueError("overlay must contain only declared regular files")
        paths = [safe_path(member.name) for member in members]
        if len(paths) != len(set(paths)) or set(paths) != set(declared):
            raise ValueError("overlay paths differ from declared manifest")
        for member in members:
            stream = tar.extractfile(member)
            data = stream.read() if stream else b""
            if len(data) != member.size or sha(data) != declared[member.name]:
                raise ValueError(f"overlay file size/SHA mismatch: {member.name}")
            payload[member.name] = data

    # Apply explicitly pinned post-overlay files outside the compressed overlay TAR.
    # This keeps the base overlay byte-identical while allowing an immutable candidate
    # artifact such as the Schema version matrix to be revised and audited separately.
    post_overlay = manifest.get("post_overlay_files", [])
    post_paths = set()
    for item in post_overlay:
        rel = safe_path(item["path"])
        source_rel = safe_path(item["source_path"])
        if rel in post_paths or rel in declared:
            raise ValueError(f"duplicate post-overlay target path: {rel}")
        post_paths.add(rel)
        data = (source / source_rel).read_bytes()
        if sha(data) != item["sha256"]:
            raise ValueError(f"post-overlay file SHA-256 mismatch: {source_rel}")
        payload[rel] = data

    if len(payload) != 159:
        raise ValueError(f"merged package payload count {len(payload)} != 159")
    checksums = "".join(f"{sha(payload[path])}  {path}\n" for path in sorted(payload, key=PurePosixPath)).encode("ascii")
    payload["PACKAGE-SHA256SUMS.txt"] = checksums
    output.mkdir(parents=True, exist_ok=True)
    archive_name = manifest["output_archive_filename"]
    archive_path = output / archive_name
    archive_root = "Stagent_R7_Policy_v1.1.0_Candidate_R2.2.6"
    with zipfile.ZipFile(archive_path, "w", compression=zipfile.ZIP_STORED, strict_timestamps=True) as archive:
        for rel in sorted(payload, key=PurePosixPath):
            info = zipfile.ZipInfo(f"{archive_root}/{rel}", date_time=ZIP_TIME)
            info.compress_type = zipfile.ZIP_STORED
            info.external_attr = (0o100644 & 0xffff) << 16
            info.create_system = 3
            archive.writestr(info, payload[rel], compress_type=zipfile.ZIP_STORED)
    archive_bytes = archive_path.read_bytes()
    if len(archive_bytes) != OUTPUT_SIZE or len(archive_bytes) != manifest["output_archive_size_bytes"] or sha(archive_bytes) != OUTPUT_SHA or sha(archive_bytes) != manifest["output_archive_sha256"]:
        raise ValueError(f"R2.2.6 archive mismatch: size={len(archive_bytes)} sha256={sha(archive_bytes)}")
    with zipfile.ZipFile(io.BytesIO(archive_bytes)) as archive:
        if archive.testzip() is not None or len(archive.namelist()) != len(set(archive.namelist())):
            raise ValueError("rebuilt archive ZIP CRC/duplicate-entry check failed")

    (output / (archive_name + ".sha256")).write_text(f"{sha(archive_bytes)}  {archive_name}\n", encoding="ascii")
    parts = []
    parts_dir = output / "archive-parts"
    parts_dir.mkdir(exist_ok=True)
    for index, offset in enumerate(range(0, len(archive_bytes), PART_BYTES), 1):
        chunk = archive_bytes[offset:offset + PART_BYTES]
        filename = f"archive-parts/{archive_name}.part-{index:03d}"
        (output / filename).write_bytes(chunk)
        parts.append({"filename": filename, "size_bytes": len(chunk), "git_blob_sha": git_blob_sha(chunk)})
    distribution = {"archive_filename": archive_name, "archive_size_bytes": len(archive_bytes), "archive_sha256": sha(archive_bytes), "package_payload_file_count": 159, "part_count": len(parts), "parts": parts}
    (output / "ARCHIVE-PARTS.json").write_text(json.dumps(distribution, indent=2) + "\n", encoding="utf-8")

    extracted = output.parent / "extracted" / archive_root
    extracted.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(archive_path) as archive:
        prefix = archive_root + "/"
        for filename in archive.namelist():
            if not filename.startswith(prefix):
                raise ValueError("unexpected top-level ZIP entry")
            rel = safe_path(filename[len(prefix):])
            destination = extracted / rel
            destination.parent.mkdir(parents=True, exist_ok=True)
            destination.write_bytes(archive.read(filename))

    report = {
        "candidate_revision": "R2.2.6",
        "candidate_source_sha": args.source_sha,
        "parent_source_sha": PARENT_COMMIT,
        "parent_archive_sha256": PARENT_SHA,
        "overlay_sha256": manifest["overlay_archive_sha256"],
        "overlay_files_verified": len(declared),
        "transient_bytecode_files_removed": len(transient),
        "archive_filename": archive_name,
        "archive_size_bytes": len(archive_bytes),
        "archive_sha256": sha(archive_bytes),
        "archive_parts": len(parts),
        "package_payload_file_count": len(payload) - 1,
        "result": "PASS_R2_2_6_DETERMINISTIC_MATERIALIZATION"
    }
    (output / "materialization-audit.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, indent=2))

if __name__ == "__main__":
    main()
