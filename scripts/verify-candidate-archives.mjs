import { createHash } from "node:crypto";
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  lstatSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

const root = path.resolve(
  process.env.CANDIDATE_ARCHIVE_ROOT ?? "governance/r7/candidates",
);

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function gitBlobSha1(bytes) {
  return createHash("sha1")
    .update(Buffer.from(`blob ${bytes.length}\0`))
    .update(bytes)
    .digest("hex");
}

function walk(directory, jsonFiles = [], manifests = []) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      walk(absolute, jsonFiles, manifests);
    } else if (entry.isFile()) {
      if (entry.name.endsWith(".json")) jsonFiles.push(absolute);
      if (entry.name === "ARCHIVE-PARTS.json") manifests.push(absolute);
    }
  }
  return { jsonFiles, manifests };
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function verifyArchive(manifestPath) {
  const directory = path.dirname(manifestPath);
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));

  assert(
    Number.isSafeInteger(manifest.part_count) && manifest.part_count > 0,
    `Invalid part_count: ${manifestPath}`,
  );
  assert(
    Array.isArray(manifest.parts) &&
      manifest.parts.length === manifest.part_count,
    `Part count does not match manifest: ${manifestPath}`,
  );
  assert(
    typeof manifest.archive_filename === "string" &&
      path.basename(manifest.archive_filename) === manifest.archive_filename &&
      manifest.archive_filename.endsWith(".zip"),
    `Unsafe archive_filename: ${manifest.archive_filename}`,
  );
  assert(
    Number.isSafeInteger(manifest.archive_size_bytes) &&
      manifest.archive_size_bytes > 0,
    `Invalid archive_size_bytes: ${manifestPath}`,
  );
  assert(
    /^[a-f0-9]{64}$/.test(manifest.archive_sha256 ?? ""),
    `Invalid archive_sha256: ${manifestPath}`,
  );
  assert(
    Number.isSafeInteger(manifest.package_payload_file_count) &&
      manifest.package_payload_file_count > 0,
    `Invalid package_payload_file_count: ${manifestPath}`,
  );

  const chunks = [];
  let totalBytes = 0;
  const seen = new Set();

  manifest.parts.forEach((part, index) => {
    const expectedSuffix = String(index + 1).padStart(3, "0");
    const basename = path.basename(part.filename ?? "");
    assert(
      basename.endsWith(`.part-${expectedSuffix}`),
      `Part order/name mismatch at index ${index + 1}: ${basename}`,
    );
    assert(!seen.has(part.filename), `Duplicate part path: ${part.filename}`);
    seen.add(part.filename);
    assert(
      typeof part.filename === "string" &&
        !path.isAbsolute(part.filename) &&
        !part.filename.split(/[\\/]/).includes(".."),
      `Unsafe part path: ${part.filename}`,
    );
    assert(
      Number.isSafeInteger(part.size_bytes) && part.size_bytes > 0,
      `Invalid part size: ${part.filename}`,
    );
    assert(
      /^[a-f0-9]{40}$/.test(part.git_blob_sha ?? ""),
      `Invalid Git blob SHA-1: ${part.filename}`,
    );

    const partPath = path.resolve(directory, part.filename);
    assert(
      partPath.startsWith(directory + path.sep),
      `Part escapes archive directory: ${part.filename}`,
    );
    const partStat = lstatSync(partPath);
    assert(
      partStat.isFile() && !partStat.isSymbolicLink(),
      `Part is not a regular file: ${part.filename}`,
    );
    const bytes = readFileSync(partPath);
    assert(
      bytes.length === part.size_bytes,
      `Part byte count mismatch: ${part.filename}; expected ${part.size_bytes}, got ${bytes.length}`,
    );
    assert(
      gitBlobSha1(bytes) === part.git_blob_sha,
      `Git blob SHA-1 mismatch: ${part.filename}`,
    );
    totalBytes += bytes.length;
    chunks.push(bytes);
  });

  assert(
    totalBytes === manifest.archive_size_bytes,
    `Total archive byte count mismatch: expected ${manifest.archive_size_bytes}, got ${totalBytes}`,
  );

  const archive = Buffer.concat(chunks);
  assert(
    archive.length === manifest.archive_size_bytes,
    "Reconstructed archive byte count mismatch.",
  );
  assert(
    sha256(archive) === manifest.archive_sha256,
    `Archive SHA-256 mismatch: ${manifestPath}`,
  );

  const tempDir = mkdtempSync(path.join(os.tmpdir(), "candidate-archive-"));
  // unzip -p may emit an individual payload larger than Node's 1 MiB default.
  // Bound captured output by the declared archive size plus modest headroom.
  const unzip = (args, options = {}) => {
    try {
      return execFileSync("unzip", args, {
        maxBuffer: manifest.archive_size_bytes + 1024 * 1024,
        ...options,
      });
    } catch (error) {
      throw new Error(
        `unzip ${args[0]} failed: ${error instanceof Error ? error.message : String(error)}`,
        { cause: error },
      );
    }
  };
  try {
    const zipPath = path.join(tempDir, manifest.archive_filename);
    writeFileSync(zipPath, archive, { flag: "wx" });

    // Invoke only the system unzip binary with fixed arguments. Never execute
    // candidate-provided shell scripts, Python, or other archive contents.
    unzip(["-tq", zipPath], { stdio: "pipe" });
    const names = unzip(["-Z1", zipPath], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    })
      .split(/\r?\n/)
      .filter(Boolean);
    const uniqueNames = new Set(names);
    assert(
      uniqueNames.size === names.length,
      "ZIP contains duplicate entry names.",
    );
    for (const name of names) {
      assert(
        !name.startsWith("/") &&
          !name.split("/").includes("..") &&
          !name.includes("\\"),
        `Unsafe ZIP entry path: ${name}`,
      );
    }
    const checksumFiles = names.filter((name) =>
      name.endsWith("/PACKAGE-SHA256SUMS.txt"),
    );
    assert(
      checksumFiles.length === 1,
      `Expected exactly one PACKAGE-SHA256SUMS.txt, found ${checksumFiles.length}`,
    );

    const checksumText = unzip(["-p", zipPath, checksumFiles[0]], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    const prefix = checksumFiles[0].slice(
      0,
      checksumFiles[0].lastIndexOf("/") + 1,
    );
    const rows = checksumText
      .split(/\r?\n/)
      .filter((line) => line.length > 0)
      .map((line) => {
        const match = /^([a-f0-9]{64})  (.+)$/.exec(line);
        assert(match, `Malformed package checksum row: ${line}`);
        return { digest: match[1], relativePath: match[2] };
      });
    assert(
      rows.length === manifest.package_payload_file_count,
      `Package checksum count mismatch: expected ${manifest.package_payload_file_count}, got ${rows.length}`,
    );

    const packagePaths = new Set();
    for (const row of rows) {
      assert(
        !path.isAbsolute(row.relativePath) &&
          !row.relativePath.split(/[\\/]/).includes(".."),
        `Unsafe package path: ${row.relativePath}`,
      );
      const archivePath = prefix + row.relativePath;
      assert(
        names.includes(archivePath),
        `Missing package file: ${archivePath}`,
      );
      assert(
        !packagePaths.has(archivePath),
        `Duplicate package path: ${archivePath}`,
      );
      packagePaths.add(archivePath);
      const fileBytes = unzip(["-p", zipPath, archivePath], {
        encoding: "buffer",
        stdio: ["ignore", "pipe", "pipe"],
      });
      assert(
        sha256(fileBytes) === row.digest,
        `Package SHA-256 mismatch: ${archivePath}`,
      );
    }
    const actualPayload = new Set(
      names.filter((name) => name.startsWith(prefix) && !name.endsWith("/")),
    );
    actualPayload.delete(checksumFiles[0]);
    assert(
      actualPayload.size === packagePaths.size &&
        [...actualPayload].every((name) => packagePaths.has(name)),
      "ZIP payload inventory does not exactly match PACKAGE-SHA256SUMS.txt.",
    );
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

try {
  assert(
    lstatSync(root).isDirectory(),
    "Candidate archive root is not a directory.",
  );
  const { jsonFiles, manifests } = walk(root);
  for (const file of jsonFiles) JSON.parse(readFileSync(file, "utf8"));
  for (const manifest of manifests) verifyArchive(manifest);

  console.log(
    `PASS: parsed ${jsonFiles.length} candidate JSON file(s); independently verified ${manifests.length} multipart archive(s), including ordered parts, byte counts, Git blob SHA-1, ZIP SHA-256, ZIP structure, and internal package checksums.`,
  );
} catch (error) {
  console.error(
    `Candidate archive integrity check failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
}
