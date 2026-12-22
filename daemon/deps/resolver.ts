import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import {
  runIsolatedInstall,
  type InstallResult,
  type InstallRunner,
} from "./strategy";

export interface DependencyManifestFile {
  path: string;
  sha256: string;
  size: number;
  mode: number;
  symlink_target: string | null;
}
export interface DependencyCopyManifest {
  lockfile_sha256: string;
  source: string;
  files: DependencyManifestFile[];
  created_at: string;
}
export interface DependencyPreparationInput {
  repoRoot: string;
  contractId: string;
  worktreePath: string;
}
export interface ValidatedDependencyPlan {
  binding: {
    repoRootReal: string;
    contractId: string;
    worktreePathReal: string;
    lockfilePath: string | null;
    lockfileSha256: string | null;
    manifestPath: string;
  };
  action: "INSTALL" | "REUSE" | "NO_DEPENDENCIES";
  securityProof:
    | { kind: "ISOLATED_COPY_MANIFEST"; manifestSha256?: string }
    | { kind: "NO_DECLARED_DEPENDENCIES" };
  consumed: boolean;
}
/** Process-local injection seam; HTTP request bodies never supply this object. */
export interface DependencyPreparationPort {
  validateForWorktree(
    input: DependencyPreparationInput,
  ): Promise<ValidatedDependencyPlan>;
  applyValidated(plan: ValidatedDependencyPlan): Promise<void>;
}

const LOCKFILES = ["package-lock.json", "pnpm-lock.yaml", "yarn.lock"] as const;
const MANIFEST_DIR = path.join(".stagent", "dependency-manifests");
const SAMPLE_LIMIT = 32;
const hash = (data: Buffer | string): string =>
  createHash("sha256").update(data).digest("hex");

function inside(parent: string, child: string): boolean {
  const rel = path.relative(parent, child);
  return (
    rel === "" ||
    (!path.isAbsolute(rel) && rel !== ".." && !rel.startsWith(`..${path.sep}`))
  );
}
function regularFile(file: string, label: string): void {
  const stat = fs.lstatSync(file, { throwIfNoEntry: false });
  if (!stat || stat.isSymbolicLink() || !stat.isFile()) {
    throw new Error(
      `E_DEPENDENCY_PLAN_INVALID: ${label} must be a regular non-symlink file`,
    );
  }
}
function manifestPathFor(root: string, contractId: string): string {
  if (!/^[A-Za-z0-9_-]+$/.test(contractId))
    throw new Error("E_DEPENDENCY_PLAN_INVALID: invalid contract id");
  return path.join(root, MANIFEST_DIR, `${contractId}.json`);
}
function worktreeBinding(input: DependencyPreparationInput) {
  const repoRoot = path.resolve(input.repoRoot);
  const repoRootReal = fs.realpathSync(repoRoot);
  if (repoRootReal !== repoRoot)
    throw new Error("E_DEPENDENCY_PATH_CHANGED: repoRoot is not canonical");
  const expected = path.join(
    repoRootReal,
    ".stagent",
    "worktrees",
    `task-${input.contractId}`,
  );
  const worktreePathReal = fs.realpathSync(path.resolve(input.worktreePath));
  const stat = fs.lstatSync(input.worktreePath);
  if (
    path.resolve(input.worktreePath) !== expected ||
    worktreePathReal !== expected ||
    stat.isSymbolicLink() ||
    !stat.isDirectory()
  ) {
    throw new Error(
      "E_DEPENDENCY_PATH_CHANGED: worktree path binding is invalid",
    );
  }
  return { repoRootReal, worktreePathReal };
}
function manifestDirectory(root: string, create: boolean): string {
  const stagent = path.join(root, ".stagent");
  const st = fs.lstatSync(stagent, { throwIfNoEntry: false });
  if (st && (st.isSymbolicLink() || !st.isDirectory())) {
    throw new Error(
      "E_DEPENDENCY_MANIFEST_INVALID: .stagent must be a real directory",
    );
  }
  if (!st && create) fs.mkdirSync(stagent);
  const dir = path.join(root, MANIFEST_DIR);
  const stat = fs.lstatSync(dir, { throwIfNoEntry: false });
  if (stat && (stat.isSymbolicLink() || !stat.isDirectory())) {
    throw new Error(
      "E_DEPENDENCY_MANIFEST_INVALID: manifest directory must be a real directory",
    );
  }
  if (!stat && create) fs.mkdirSync(dir);
  if (!inside(root, dir))
    throw new Error(
      "E_DEPENDENCY_MANIFEST_INVALID: manifest path escaped repoRoot",
    );
  return dir;
}
function getLockfile(root: string, worktree: string) {
  const name = LOCKFILES.find((candidate) =>
    fs.existsSync(path.join(root, candidate)),
  );
  if (!name) return null;
  const host = path.join(root, name),
    local = path.join(worktree, name);
  regularFile(host, "host lockfile");
  regularFile(local, "worktree lockfile");
  const hostHash = hash(fs.readFileSync(host)),
    localHash = hash(fs.readFileSync(local));
  if (hostHash !== localHash)
    throw new Error(
      "E_DEPENDENCY_LOCKFILE_MISMATCH: host/worktree lockfiles differ",
    );
  return { path: local, sha256: localHash };
}
function declaredDependencies(worktree: string): boolean {
  const file = path.join(worktree, "package.json");
  if (!fs.existsSync(file)) return false;
  regularFile(file, "package.json");
  const json = JSON.parse(fs.readFileSync(file, "utf8")) as Record<
    string,
    unknown
  >;
  return [
    "dependencies",
    "devDependencies",
    "optionalDependencies",
    "peerDependencies",
  ].some((key) => {
    const value = json[key];
    return (
      typeof value === "object" &&
      value !== null &&
      Object.keys(value as Record<string, unknown>).length > 0
    );
  });
}
function nodeModules(worktree: string): string {
  return path.join(worktree, "node_modules");
}
function assertPrivateNodeModules(worktree: string): string {
  const root = nodeModules(worktree),
    st = fs.lstatSync(root, { throwIfNoEntry: false });
  if (!st || st.isSymbolicLink() || !st.isDirectory()) {
    throw new Error(
      "E_DEPENDENCY_COPY_INVALID: node_modules must be a real directory",
    );
  }
  const real = fs.realpathSync(root);
  if (real !== root || !inside(worktree, real))
    throw new Error(
      "E_DEPENDENCY_COPY_INVALID: node_modules resolves outside worktree",
    );
  return real;
}
function collectFiles(
  root: string,
  withHash: boolean,
): DependencyManifestFile[] {
  const rootReal = fs.realpathSync(root),
    out: DependencyManifestFile[] = [];
  const walk = (dir: string): void => {
    for (const name of fs.readdirSync(dir).sort()) {
      const full = path.join(dir, name),
        rel = path.relative(root, full).split(path.sep).join("/");
      const st = fs.lstatSync(full);
      if (st.isSymbolicLink()) {
        const target = fs.readlinkSync(full),
          resolved = path.resolve(path.dirname(full), target);
        if (
          path.isAbsolute(target) ||
          !inside(rootReal, resolved) ||
          !inside(rootReal, fs.realpathSync(full))
        ) {
          throw new Error(
            `E_DEPENDENCY_COPY_INVALID: dependency symlink escapes node_modules: ${rel}`,
          );
        }
        out.push({
          path: rel,
          sha256: withHash ? hash(Buffer.from(target)) : "",
          size: Buffer.byteLength(target),
          mode: st.mode & 0o7777,
          symlink_target: target,
        });
      } else if (st.isDirectory()) walk(full);
      else if (st.isFile())
        out.push({
          path: rel,
          sha256: withHash ? hash(fs.readFileSync(full)) : "",
          size: st.size,
          mode: st.mode & 0o7777,
          symlink_target: null,
        });
      else
        throw new Error(`E_DEPENDENCY_COPY_INVALID: unsupported entry: ${rel}`);
    }
  };
  walk(root);
  return out.sort((a, b) => a.path.localeCompare(b.path));
}
function sample(files: DependencyManifestFile[]): DependencyManifestFile[] {
  if (files.length <= SAMPLE_LIMIT) return files;
  const indexes = new Set<number>();
  for (let i = 0; i < SAMPLE_LIMIT; i++)
    indexes.add(Math.floor((i * (files.length - 1)) / (SAMPLE_LIMIT - 1)));
  return [...indexes].sort((a, b) => a - b).map((i) => files[i]!);
}
function manifestShape(value: unknown): value is DependencyCopyManifest {
  if (typeof value !== "object" || value === null) return false;
  const m = value as Record<string, unknown>;
  return (
    typeof m["lockfile_sha256"] === "string" &&
    /^[a-f0-9]{64}$/.test(m["lockfile_sha256"]) &&
    typeof m["source"] === "string" &&
    m["source"].length > 0 &&
    typeof m["created_at"] === "string" &&
    Number.isFinite(Date.parse(m["created_at"])) &&
    Array.isArray(m["files"]) &&
    m["files"].every((raw) => {
      if (typeof raw !== "object" || raw === null) return false;
      const f = raw as Record<string, unknown>;
      return (
        typeof f["path"] === "string" &&
        !path.posix.isAbsolute(f["path"]) &&
        !f["path"]
          .split("/")
          .some((p) => p === "" || p === "." || p === "..") &&
        typeof f["sha256"] === "string" &&
        /^[a-f0-9]{64}$/.test(f["sha256"]) &&
        Number.isSafeInteger(f["size"]) &&
        (f["size"] as number) >= 0 &&
        Number.isSafeInteger(f["mode"]) &&
        (f["symlink_target"] === null ||
          typeof f["symlink_target"] === "string")
      );
    })
  );
}
function verifyManifest(
  m: DependencyCopyManifest,
  worktree: string,
  lockHash: string,
): boolean {
  try {
    if (m["lockfile_sha256"] !== lockHash) return false;
    const root = assertPrivateNodeModules(worktree),
      actual = collectFiles(root, false);
    if (actual.length !== m["files"].length) return false;
    for (let i = 0; i < actual.length; i++) {
      const a = actual[i]!,
        b = m["files"][i]!;
      if (
        a.path !== b.path ||
        a.size !== b.size ||
        a.mode !== b.mode ||
        a.symlink_target !== b.symlink_target
      )
        return false;
    }
    for (const f of sample(m["files"])) {
      const full = path.join(root, ...f["path"].split("/"));
      const digest =
        f["symlink_target"] === null
          ? hash(fs.readFileSync(full))
          : hash(Buffer.from(fs.readlinkSync(full)));
      if (digest !== f["sha256"]) return false;
    }
    return true;
  } catch {
    return false;
  }
}
function readManifest(file: string) {
  const st = fs.lstatSync(file, { throwIfNoEntry: false });
  if (!st) return { exists: false as const };
  if (st.isSymbolicLink() || !st.isFile())
    throw new Error(
      "E_DEPENDENCY_MANIFEST_INVALID: manifest must be a regular non-symlink file",
    );
  const raw = fs.readFileSync(file, "utf8");
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return { exists: true as const };
  }
  if (!manifestShape(value)) return { exists: true as const };
  return { exists: true as const, manifest: value, digest: hash(raw) };
}
function inodeSet(root: string): Set<string> {
  const set = new Set<string>(),
    st = fs.lstatSync(root, { throwIfNoEntry: false });
  if (!st || st.isSymbolicLink() || !st.isDirectory()) return set;
  const walk = (dir: string): void => {
    for (const name of fs.readdirSync(dir)) {
      const full = path.join(dir, name),
        item = fs.lstatSync(full);
      if (item.isSymbolicLink()) continue;
      if (item.isDirectory()) walk(full);
      else if (item.isFile()) set.add(`${item.dev}:${item.ino}`);
    }
  };
  walk(root);
  return set;
}
function assertNoSharedHostInodes(repoRoot: string, worktree: string): void {
  const host = inodeSet(path.join(repoRoot, "node_modules"));
  if (!host.size) return;
  const root = assertPrivateNodeModules(worktree);
  const walk = (dir: string): void => {
    for (const name of fs.readdirSync(dir)) {
      const full = path.join(dir, name),
        st = fs.lstatSync(full);
      if (st.isSymbolicLink()) continue;
      if (st.isDirectory()) walk(full);
      else if (st.isFile() && host.has(`${st.dev}:${st.ino}`)) {
        throw new Error(
          "E_DEPENDENCY_COPY_INVALID: worktree shares an inode with host node_modules",
        );
      }
    }
  };
  walk(root);
}
function writeManifest(
  root: string,
  file: string,
  value: DependencyCopyManifest,
): string {
  const dir = manifestDirectory(root, true);
  if (path.dirname(file) !== dir)
    throw new Error("E_DEPENDENCY_MANIFEST_INVALID: unexpected manifest path");
  const raw = `${JSON.stringify(value, null, 2)}\n`,
    temp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temp, raw, { flag: "wx", mode: 0o600 });
  try {
    fs.renameSync(temp, file);
  } catch (err) {
    fs.rmSync(temp, { force: true });
    throw err;
  }
  return hash(raw);
}

export function assertDependencyPreparationBindingCurrent(
  plan: ValidatedDependencyPlan,
  expected: DependencyPreparationInput,
): void {
  const current = worktreeBinding(expected),
    expectedManifest = manifestPathFor(
      current.repoRootReal,
      expected.contractId,
    );
  if (
    plan.binding.repoRootReal !== current.repoRootReal ||
    plan.binding.contractId !== expected.contractId ||
    plan.binding.worktreePathReal !== current.worktreePathReal ||
    plan.binding.manifestPath !== expectedManifest ||
    inside(current.worktreePathReal, plan.binding.manifestPath)
  ) {
    throw new Error("E_DEPENDENCY_PLAN_STALE: dependency binding changed");
  }
  if (plan.binding.lockfilePath === null) {
    const anyLock = LOCKFILES.some(
      (name) =>
        fs.existsSync(path.join(current.repoRootReal, name)) ||
        fs.existsSync(path.join(current.worktreePathReal, name)),
    );
    if (
      anyLock ||
      plan.binding.lockfileSha256 !== null ||
      declaredDependencies(current.worktreePathReal)
    ) {
      throw new Error("E_DEPENDENCY_PLAN_STALE: no-dependency binding changed");
    }
  } else {
    regularFile(plan.binding.lockfilePath, "worktree lockfile");
    const local = hash(fs.readFileSync(plan.binding.lockfilePath));
    const hostPath = path.join(
      current.repoRootReal,
      path.basename(plan.binding.lockfilePath),
    );
    regularFile(hostPath, "host lockfile");
    if (
      local !== plan.binding.lockfileSha256 ||
      hash(fs.readFileSync(hostPath)) !== local ||
      !inside(current.worktreePathReal, plan.binding.lockfilePath)
    ) {
      throw new Error("E_DEPENDENCY_PLAN_STALE: lockfile binding changed");
    }
  }
}
export function assertValidatedDependencyCopy(
  plan: ValidatedDependencyPlan,
): void {
  if (plan.securityProof.kind === "NO_DECLARED_DEPENDENCIES") {
    if (
      fs.lstatSync(nodeModules(plan.binding.worktreePathReal), {
        throwIfNoEntry: false,
      })
    ) {
      throw new Error(
        "E_DEPENDENCY_COPY_INVALID: unexpected node_modules for no-dependency worktree",
      );
    }
    return;
  }
  const saved = readManifest(plan.binding.manifestPath);
  if (
    !saved.exists ||
    !saved.manifest ||
    saved.digest !== plan.securityProof.manifestSha256 ||
    !plan.binding.lockfileSha256 ||
    !verifyManifest(
      saved.manifest,
      plan.binding.worktreePathReal,
      plan.binding.lockfileSha256,
    )
  ) {
    throw new Error(
      "E_DEPENDENCY_COPY_INVALID: manifest or sampled dependency hashes do not match",
    );
  }
  assertNoSharedHostInodes(
    plan.binding.repoRootReal,
    plan.binding.worktreePathReal,
  );
}

export function createDefaultDependencyPreparationPort(options: {
  repoRoot: string;
  runner: InstallRunner;
  now?: () => Date;
}): DependencyPreparationPort {
  const repoRoot = path.resolve(options.repoRoot);
  return {
    async validateForWorktree(input) {
      const { repoRootReal, worktreePathReal } = worktreeBinding({
        ...input,
        repoRoot,
      });
      const manifestPath = manifestPathFor(repoRootReal, input.contractId),
        lock = getLockfile(repoRootReal, worktreePathReal);
      const nodeStat = fs.lstatSync(nodeModules(worktreePathReal), {
        throwIfNoEntry: false,
      });
      if (!lock) {
        if (declaredDependencies(worktreePathReal) || nodeStat) {
          throw new Error(
            "E_DEPENDENCY_PLAN_BLOCKED: dependencies require a consistent lockfile and private install",
          );
        }
        return {
          binding: {
            repoRootReal,
            contractId: input.contractId,
            worktreePathReal,
            lockfilePath: null,
            lockfileSha256: null,
            manifestPath,
          },
          action: "NO_DEPENDENCIES",
          securityProof: { kind: "NO_DECLARED_DEPENDENCIES" },
          consumed: false,
        };
      }
      const dir = manifestDirectory(repoRootReal, false);
      if (!inside(dir, manifestPath))
        throw new Error(
          "E_DEPENDENCY_MANIFEST_INVALID: manifest escaped daemon directory",
        );
      const saved = readManifest(manifestPath);
      if (nodeStat?.isSymbolicLink())
        throw new Error(
          "E_DEPENDENCY_HOST_SYMLINK_FORBIDDEN: stale symlink was not removed",
        );
      if (nodeStat && !nodeStat.isDirectory())
        throw new Error(
          "E_DEPENDENCY_VIEW_CONFLICT: node_modules is not a directory",
        );
      if (nodeStat && !saved.exists)
        throw new Error(
          "E_DEPENDENCY_VIEW_CONFLICT: unmanaged node_modules has no daemon manifest",
        );
      const binding = {
        repoRootReal,
        contractId: input.contractId,
        worktreePathReal,
        lockfilePath: lock.path,
        lockfileSha256: lock.sha256,
        manifestPath,
      };
      if (
        nodeStat &&
        saved.manifest &&
        saved.digest &&
        verifyManifest(saved.manifest, worktreePathReal, lock.sha256)
      ) {
        return {
          binding,
          action: "REUSE",
          securityProof: {
            kind: "ISOLATED_COPY_MANIFEST",
            manifestSha256: saved.digest,
          },
          consumed: false,
        };
      }
      return {
        binding,
        action: "INSTALL",
        securityProof: { kind: "ISOLATED_COPY_MANIFEST" },
        consumed: false,
      };
    },
    async applyValidated(plan) {
      const expected = {
        repoRoot: plan.binding.repoRootReal,
        contractId: plan.binding.contractId,
        worktreePath: plan.binding.worktreePathReal,
      };
      assertDependencyPreparationBindingCurrent(plan, expected);
      if (plan.action === "NO_DEPENDENCIES" || plan.action === "REUSE") {
        assertValidatedDependencyCopy(plan);
        return;
      }
      if (
        plan.action !== "INSTALL" ||
        !plan.binding.lockfilePath ||
        !plan.binding.lockfileSha256
      ) {
        throw new Error("E_DEPENDENCY_PLAN_INVALID: invalid apply action");
      }
      const nodePath = nodeModules(plan.binding.worktreePathReal);
      const prior = fs.lstatSync(nodePath, { throwIfNoEntry: false });
      const priorManifest = readManifest(plan.binding.manifestPath);
      if (prior) {
        if (prior.isSymbolicLink() || !prior.isDirectory()) {
          throw new Error(
            "E_DEPENDENCY_VIEW_CONFLICT: refusing to replace unknown node_modules",
          );
        }
        if (!priorManifest.exists) {
          throw new Error(
            "E_DEPENDENCY_VIEW_CONFLICT: refusing to replace unmanaged node_modules",
          );
        }
        const real = fs.realpathSync(nodePath);
        if (real !== nodePath || !inside(plan.binding.worktreePathReal, real)) {
          throw new Error(
            "E_DEPENDENCY_VIEW_CONFLICT: node_modules escaped worktree",
          );
        }
        fs.rmSync(real, { recursive: true, force: false });
      }
      // Also replace a stale manifest when node_modules is already absent (crash recovery).
      if (priorManifest.exists)
        fs.rmSync(plan.binding.manifestPath, { force: true });

      const cleanupFailedInstall = (): void => {
        const partial = fs.lstatSync(nodePath, { throwIfNoEntry: false });
        if (partial?.isSymbolicLink()) fs.unlinkSync(nodePath);
        else if (partial?.isDirectory())
          fs.rmSync(nodePath, { recursive: true, force: true });
        fs.rmSync(plan.binding.manifestPath, { force: true });
      };
      let result: InstallResult;
      try {
        result = await runIsolatedInstall({
          worktreePath: plan.binding.worktreePathReal,
          runner: options.runner,
        });
      } catch (error) {
        cleanupFailedInstall();
        throw error;
      }
      if (!result.success) {
        cleanupFailedInstall();
        throw new Error(
          "E_DEPENDENCY_INSTALL_FAILED: frozen worktree install failed",
        );
      }
      try {
        const root = assertPrivateNodeModules(plan.binding.worktreePathReal);
        assertNoSharedHostInodes(
          plan.binding.repoRootReal,
          plan.binding.worktreePathReal,
        );
        const value: DependencyCopyManifest = {
          lockfile_sha256: plan.binding.lockfileSha256,
          source: `worktree-lockfile:${path.basename(result.command)} ${result.args.join(" ")}`,
          files: collectFiles(root, true),
          created_at: (options.now ?? (() => new Date()))().toISOString(),
        };
        plan.securityProof = {
          kind: "ISOLATED_COPY_MANIFEST",
          manifestSha256: writeManifest(
            plan.binding.repoRootReal,
            plan.binding.manifestPath,
            value,
          ),
        };
        assertValidatedDependencyCopy(plan);
      } catch (error) {
        cleanupFailedInstall();
        throw error;
      }
    },
  };
}

/** Remove a stale node_modules symlink only; real/unknown directories are untouched. */
export async function unmountDependencySymlink(
  worktreePath: string,
): Promise<boolean> {
  const target = path.resolve(worktreePath, "node_modules"),
    stat = fs.lstatSync(target, { throwIfNoEntry: false });
  if (!stat) return true;
  if (stat.isSymbolicLink()) {
    fs.unlinkSync(target);
    return true;
  }
  return false;
}
