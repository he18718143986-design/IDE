import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import {
  assertDependencyPreparationBindingCurrent,
  assertValidatedDependencyCopy,
  type DependencyPreparationInput,
  type DependencyPreparationPort,
  type ValidatedDependencyPlan,
} from "../../daemon/deps/resolver";

const FIXTURE_PACKAGE = "fixture-isolated-dependency";
const FIXTURE_VERSION = "1.0.0";
const LOCKFILE_NAME = "package-lock.json";
const MANIFEST_DIRECTORY = path.join(".stagent", "dependency-manifests");
const DEPENDENCY_FILE = "fixture-isolated-dependency/index.js";

export interface FixtureDependencyPreparationTrace {
  validatedPlans: ValidatedDependencyPlan[];
  appliedPlans: ValidatedDependencyPlan[];
}

export interface FixtureDependencyPreparation {
  port: DependencyPreparationPort;
  trace: FixtureDependencyPreparationTrace;
}

const sha256 = (value: Buffer | string): string =>
  createHash("sha256").update(value).digest("hex");

function regularFile(file: string, label: string): void {
  const stat = fs.lstatSync(file, { throwIfNoEntry: false });
  if (!stat || stat.isSymbolicLink() || !stat.isFile()) {
    throw new Error(
      `E_FIXTURE_DEPENDENCY_INVALID: ${label} must be a regular file`,
    );
  }
}

function isInside(parent: string, child: string): boolean {
  const relative = path.relative(parent, child);
  return (
    relative === "" ||
    (!path.isAbsolute(relative) &&
      relative !== ".." &&
      !relative.startsWith(`..${path.sep}`))
  );
}

function fixturePaths(repoRootReal: string, input: DependencyPreparationInput) {
  if (!/^[A-Za-z0-9_-]+$/.test(input.contractId)) {
    throw new Error("E_FIXTURE_DEPENDENCY_INVALID: invalid contract id");
  }
  const worktreePathReal = path.join(
    repoRootReal,
    ".stagent",
    "worktrees",
    `task-${input.contractId}`,
  );
  if (path.resolve(input.repoRoot) !== repoRootReal) {
    throw new Error(
      "E_FIXTURE_DEPENDENCY_PATH_INVALID: repoRoot is not canonical",
    );
  }
  if (path.resolve(input.worktreePath) !== worktreePathReal) {
    throw new Error(
      "E_FIXTURE_DEPENDENCY_PATH_INVALID: unexpected worktreePath",
    );
  }
  const worktreeStat = fs.lstatSync(worktreePathReal, {
    throwIfNoEntry: false,
  });
  if (
    !worktreeStat ||
    worktreeStat.isSymbolicLink() ||
    !worktreeStat.isDirectory() ||
    fs.realpathSync(worktreePathReal) !== worktreePathReal
  ) {
    throw new Error(
      "E_FIXTURE_DEPENDENCY_PATH_INVALID: worktreePath is not the real worktree directory",
    );
  }
  const gitEntry = fs.lstatSync(path.join(worktreePathReal, ".git"), {
    throwIfNoEntry: false,
  });
  if (!gitEntry || gitEntry.isSymbolicLink() || !gitEntry.isFile()) {
    throw new Error(
      "E_FIXTURE_DEPENDENCY_PATH_INVALID: .git worktree pointer is missing or invalid",
    );
  }

  const hostLockfilePath = path.join(repoRootReal, LOCKFILE_NAME);
  const lockfilePath = path.join(worktreePathReal, LOCKFILE_NAME);
  regularFile(hostLockfilePath, "host lockfile");
  regularFile(lockfilePath, "worktree lockfile");
  const hostLockfile = fs.readFileSync(hostLockfilePath);
  const worktreeLockfile = fs.readFileSync(lockfilePath);
  const lockfileSha256 = sha256(worktreeLockfile);
  if (
    !hostLockfile.equals(worktreeLockfile) ||
    sha256(hostLockfile) !== lockfileSha256
  ) {
    throw new Error(
      "E_FIXTURE_DEPENDENCY_LOCKFILE_MISMATCH: host/worktree lockfiles differ",
    );
  }

  regularFile(
    path.join(worktreePathReal, "package.json"),
    "worktree package.json",
  );
  const packageJson = JSON.parse(
    fs.readFileSync(path.join(worktreePathReal, "package.json"), "utf8"),
  ) as { dependencies?: Record<string, string> };
  const lockJson = JSON.parse(worktreeLockfile.toString("utf8")) as {
    packages?: Record<
      string,
      { dependencies?: Record<string, string> } | undefined
    >;
  };
  if (
    packageJson.dependencies?.[FIXTURE_PACKAGE] !== FIXTURE_VERSION ||
    lockJson.packages?.[""]?.dependencies?.[FIXTURE_PACKAGE] !== FIXTURE_VERSION
  ) {
    throw new Error(
      "E_FIXTURE_DEPENDENCY_INVALID: fixture dependency is not declared and lockfile-bound",
    );
  }

  const stagentPath = path.join(repoRootReal, ".stagent");
  const stagentStat = fs.lstatSync(stagentPath, { throwIfNoEntry: false });
  if (
    !stagentStat ||
    stagentStat.isSymbolicLink() ||
    !stagentStat.isDirectory()
  ) {
    throw new Error(
      "E_FIXTURE_DEPENDENCY_PATH_INVALID: .stagent must be a real directory",
    );
  }

  const nodeModulesPath = path.join(worktreePathReal, "node_modules");
  if (fs.lstatSync(nodeModulesPath, { throwIfNoEntry: false })) {
    throw new Error(
      "E_FIXTURE_DEPENDENCY_CONFLICT: node_modules already exists",
    );
  }

  const manifestDirectory = path.join(repoRootReal, MANIFEST_DIRECTORY);
  const manifestDirectoryStat = fs.lstatSync(manifestDirectory, {
    throwIfNoEntry: false,
  });
  if (
    manifestDirectoryStat &&
    (manifestDirectoryStat.isSymbolicLink() ||
      !manifestDirectoryStat.isDirectory())
  ) {
    throw new Error(
      "E_FIXTURE_DEPENDENCY_PATH_INVALID: manifest directory is not a real directory",
    );
  }
  if (isInside(worktreePathReal, manifestDirectory)) {
    throw new Error(
      "E_FIXTURE_DEPENDENCY_PATH_INVALID: manifest directory is inside the worktree",
    );
  }

  const manifestPath = path.join(manifestDirectory, `${input.contractId}.json`);
  if (fs.lstatSync(manifestPath, { throwIfNoEntry: false })) {
    throw new Error(
      "E_FIXTURE_DEPENDENCY_CONFLICT: dependency manifest already exists",
    );
  }

  return {
    repoRootReal,
    worktreePathReal,
    lockfilePath,
    lockfileSha256,
    manifestDirectory,
    manifestPath,
    nodeModulesPath,
  };
}

/**
 * Test-only, lockfile-bound isolated-copy port. It creates a fresh private
 * fixture dependency tree; it never links to or reads files from host node_modules.
 */
export function createFixtureIsolatedCopyDependencyPreparation(
  repoRootInput: string,
): FixtureDependencyPreparation {
  const repoRootReal = fs.realpathSync(path.resolve(repoRootInput));
  const trace: FixtureDependencyPreparationTrace = {
    validatedPlans: [],
    appliedPlans: [],
  };

  const port: DependencyPreparationPort = {
    async validateForWorktree(input) {
      const paths = fixturePaths(repoRootReal, input);
      const plan: ValidatedDependencyPlan = {
        binding: {
          repoRootReal: paths.repoRootReal,
          contractId: input.contractId,
          worktreePathReal: paths.worktreePathReal,
          lockfilePath: paths.lockfilePath,
          lockfileSha256: paths.lockfileSha256,
          manifestPath: paths.manifestPath,
        },
        action: "INSTALL",
        securityProof: { kind: "ISOLATED_COPY_MANIFEST" },
        consumed: false,
      };
      trace.validatedPlans.push(plan);
      return plan;
    },

    async applyValidated(plan) {
      if (
        !plan.securityProof ||
        plan.securityProof.kind !== "ISOLATED_COPY_MANIFEST"
      ) {
        throw new Error(
          "E_FIXTURE_DEPENDENCY_SECURITY_PROOF_INVALID: only ISOLATED_COPY_MANIFEST is accepted",
        );
      }
      if (plan.securityProof.manifestSha256 !== undefined) {
        throw new Error(
          "E_FIXTURE_DEPENDENCY_PLAN_REPLAY: manifest proof is already complete",
        );
      }
      if (plan.consumed !== true || plan.action !== "INSTALL") {
        throw new Error(
          "E_FIXTURE_DEPENDENCY_PLAN_INVALID: plan must be consumed and install-bound",
        );
      }

      const input: DependencyPreparationInput = {
        repoRoot: repoRootReal,
        contractId: plan.binding.contractId,
        worktreePath: plan.binding.worktreePathReal,
      };
      const paths = fixturePaths(repoRootReal, input);
      if (
        plan.binding.repoRootReal !== paths.repoRootReal ||
        plan.binding.worktreePathReal !== paths.worktreePathReal ||
        plan.binding.lockfilePath !== paths.lockfilePath ||
        plan.binding.lockfileSha256 !== paths.lockfileSha256 ||
        plan.binding.manifestPath !== paths.manifestPath
      ) {
        throw new Error(
          "E_FIXTURE_DEPENDENCY_PLAN_STALE: fixture plan binding changed",
        );
      }
      assertDependencyPreparationBindingCurrent(plan, input);

      fs.mkdirSync(paths.nodeModulesPath);
      const packageDirectory = path.join(
        paths.nodeModulesPath,
        "fixture-isolated-dependency",
      );
      fs.mkdirSync(packageDirectory);
      const dependencyFile = path.join(packageDirectory, "index.js");
      const dependencyContent = "module.exports = 'isolated-fixture-copy';\n";
      fs.writeFileSync(dependencyFile, dependencyContent, {
        flag: "wx",
        mode: 0o644,
      });
      const dependencyStat = fs.lstatSync(dependencyFile);
      if (dependencyStat.isSymbolicLink() || !dependencyStat.isFile()) {
        throw new Error(
          "E_FIXTURE_DEPENDENCY_COPY_INVALID: fixture file is not a regular file",
        );
      }

      fs.mkdirSync(paths.manifestDirectory, { recursive: true });
      const manifest = {
        lockfile_sha256: paths.lockfileSha256,
        source: "fixture-isolated-copy:lockfile-bound-private-directory",
        files: [
          {
            path: DEPENDENCY_FILE,
            sha256: sha256(fs.readFileSync(dependencyFile)),
            size: dependencyStat.size,
            mode: dependencyStat.mode & 0o7777,
            symlink_target: null,
          },
        ],
        created_at: new Date().toISOString(),
      };
      const manifestRaw = `${JSON.stringify(manifest, null, 2)}\n`;
      fs.writeFileSync(paths.manifestPath, manifestRaw, {
        flag: "wx",
        mode: 0o600,
      });

      plan.securityProof = {
        kind: "ISOLATED_COPY_MANIFEST",
        manifestSha256: sha256(manifestRaw),
      };
      assertDependencyPreparationBindingCurrent(plan, input);
      assertValidatedDependencyCopy(plan);
      trace.appliedPlans.push(plan);
    },
  };

  return { port, trace };
}
