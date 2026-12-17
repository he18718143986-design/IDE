import { afterEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  packageLocalBaselineGateBin,
  packageLocalStagentBin,
  resolveStagentCli,
} from "../../daemon/cli-host/resolve-stagent-cli";

const roots: string[] = [];

function packageFixture(options: { baselineBin?: boolean } = {}): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-cli-resolve-"));
  roots.push(root);
  fs.mkdirSync(path.join(root, "node_modules", "tsx", "dist"), {
    recursive: true,
  });
  fs.mkdirSync(path.join(root, "bin"), { recursive: true });
  fs.writeFileSync(
    path.join(root, "node_modules", "tsx", "dist", "cli.mjs"),
    "",
  );
  fs.writeFileSync(packageLocalStagentBin(root), "");
  if (options.baselineBin !== false) {
    fs.writeFileSync(packageLocalBaselineGateBin(root), "");
  }
  return root;
}

afterEach(() => {
  for (const root of roots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

describe("resolveStagentCli", () => {
  it("routes baseline-gate commands through the lightweight entrypoint", () => {
    const packageRoot = packageFixture();
    const result = resolveStagentCli({
      executable: "stagent",
      args: ["check", "baseline-gate", "--id", "baseline-safety-secrets"],
      execPath: "/node",
      packageRoot,
    });

    expect(result).toEqual({
      ok: true,
      executable: "/node",
      args: [
        path.join(packageRoot, "node_modules", "tsx", "dist", "cli.mjs"),
        packageLocalBaselineGateBin(packageRoot),
        "check",
        "baseline-gate",
        "--id",
        "baseline-safety-secrets",
      ],
    });
  });

  it("keeps other stagent commands on the normal CLI entrypoint", () => {
    const packageRoot = packageFixture();
    const result = resolveStagentCli({
      executable: "stagent",
      args: ["status", "--repo", "/tmp/repo"],
      execPath: "/node",
      packageRoot,
    });

    expect(result).toEqual({
      ok: true,
      executable: "/node",
      args: [
        path.join(packageRoot, "node_modules", "tsx", "dist", "cli.mjs"),
        packageLocalStagentBin(packageRoot),
        "status",
        "--repo",
        "/tmp/repo",
      ],
    });
  });

  it("fails closed when the lightweight entrypoint is missing", () => {
    const packageRoot = packageFixture({ baselineBin: false });
    expect(
      resolveStagentCli({
        executable: "stagent",
        args: ["check", "baseline-gate", "--id", "baseline-safety-secrets"],
        execPath: "/node",
        packageRoot,
      }),
    ).toEqual({ ok: false, reason: "missing_bin" });
  });
});
