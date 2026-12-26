import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve("governance/r7/candidates");

function walk(directory, jsonFiles = [], manifests = []) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      walk(absolute, jsonFiles, manifests);
    } else if (entry.isFile()) {
      if (entry.name.endsWith(".json")) {
        jsonFiles.push(absolute);
      }
      if (entry.name === "ARCHIVE-PARTS.json") {
        manifests.push(absolute);
      }
    }
  }
  return { jsonFiles, manifests };
}

try {
  if (!existsSync(root)) {
    throw new Error("Candidate archive root is not a directory.");
  }

  const { jsonFiles, manifests } = walk(root);
  for (const file of jsonFiles) {
    JSON.parse(readFileSync(file, "utf8"));
  }

  for (const manifest of manifests) {
    const directory = path.dirname(manifest);
    const reassemble = path.join(directory, "reassemble.sh");
    if (!existsSync(reassemble)) {
      throw new Error(`Archive manifest has no reassemble.sh: ${manifest}`);
    }
    execFileSync("sh", [reassemble], {
      cwd: directory,
      stdio: "inherit",
    });
  }

  console.log(
    `PASS: parsed ${jsonFiles.length} candidate JSON file(s); verified ${manifests.length} multipart archive(s).`,
  );
} catch (error) {
  console.error(
    `Candidate archive integrity check failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
}
