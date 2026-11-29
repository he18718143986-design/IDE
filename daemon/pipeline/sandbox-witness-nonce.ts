/**
 * TASK-P1.4 / TASK-P1.9: 沙箱见证 Nonce 与会话级绑定及跨进程文件持久化模块。
 *
 * 核心安全边界与规范约束（红线）：
 * 1. CSPRNG 随机 Nonce：必须基于 node:crypto (如 randomBytes 或 randomUUID)，禁用 Math.random；
 * 2. 上下文绑定：将 Nonce 强绑定至 contract_id、contract_revision、session_id、规范化 worktree_root；
 * 3. 单次原子消费与防重放：已消费 Nonce 再次使用直接拒绝（fail-closed）；
 * 4. 原子文件持久化（REC-P18-01）：支持基于本地目录（默认 .stagent/security/nonces/）的文件原子写入与冷启动恢复；
 *    已消费标记必须与 Nonce 记录同步持久化，严禁只存未消费项导致重启后放行重放；
 * 5. TTL/GC 清理策略（REC-P18-03）：实现 Nonce 过期清理策略，严格保证不误删未过期、未消费的合法项；
 * 6. 诚实边界记录（Honest Boundary）：跨进程持久化可保证 Daemon 重启后防重放与合流恢复；
 *    但不宣称硬件级 Attestation 或是分布式多节点高可用。
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const DEFAULT_NONCE_STORAGE_DIR = ".stagent/security/nonces";
export const DEFAULT_CONSUMED_NONCE_TTL_MS = 24 * 60 * 60 * 1000; // 24小时
export const DEFAULT_UNCONSUMED_NONCE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7天

export interface WitnessNonceBinding {
  readonly nonce: string;
  readonly contract_id: string;
  readonly contract_revision: number;
  readonly session_id: string;
  readonly worktree_root: string;
  readonly created_at: string;
  consumed: boolean;
  consumed_at?: string;
}

export interface WitnessNonceStoreOptions {
  /**
   * 落盘目录路径。若显式传 null 则为纯内存模式；
   * 若传 string，则按该绝对或相对路径解析；
   * 若不传或为 undefined，且 STAGENT_NONCE_DIR 环境变量存在，则使用该环境变量；
   * 若提供了 repoRoot，则解析为 path.resolve(repoRoot, DEFAULT_NONCE_STORAGE_DIR)；
   * 兜底回退：path.resolve(process.cwd(), DEFAULT_NONCE_STORAGE_DIR)（带 isDefaultCwdStorage 标记）。
   */
  storageDir?: string | null | undefined;
  /**
   * TASK-P1.12：仓库根目录。注入权威 repoRoot 消除隐式 process.cwd() 漂移缺陷。
   */
  repoRoot?: string | undefined;
  /**
   * 是否在初始化时自动从磁盘扫描恢复已持久化的 Nonce（默认 true，若 storageDir 为 null 则不恢复）
   */
  autoRecover?: boolean | undefined;
}

export class WitnessNonceError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(`[${code}] ${message}`);
    this.name = "WitnessNonceError";
    this.code = code;
  }
}

export function normalizeWorktreePath(p: string): string {
  const resolved = path
    .resolve(p)
    .split(/[\\/]+/)
    .join("/")
    .replace(/\/$/, "");
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

/** 原子写入字符串/Buffer：写入同目录临时文件后重命名，防止半写 */
function writeAtomic(dest: string, content: string | Buffer): void {
  const dir = path.dirname(dest);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = path.join(
    dir,
    `.tmp-${path.basename(dest)}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`,
  );
  try {
    fs.writeFileSync(tmpPath, content, "utf8");
    fs.renameSync(tmpPath, dest);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore
    }
    throw err;
  }
}

export class WitnessNonceStore {
  private readonly nonces = new Map<string, WitnessNonceBinding>();
  private readonly storageDir: string | null;
  /** TASK-P1.12: 标识该 Store 是否使用了隐式 process.cwd() 兜底解析（用于跨工作区单例重绑定与安全诊断） */
  readonly isDefaultCwdStorage: boolean;
  /** TASK-P1.12: 绑定的权威仓库根路径（若有） */
  readonly boundRepoRoot: string | null;

  constructor(options?: WitnessNonceStoreOptions) {
    this.boundRepoRoot = options?.repoRoot
      ? path.resolve(options.repoRoot)
      : null;
    if (options?.storageDir === null) {
      this.storageDir = null;
      this.isDefaultCwdStorage = false;
    } else if (typeof options?.storageDir === "string") {
      this.storageDir = path.resolve(options.storageDir);
      this.isDefaultCwdStorage = false;
    } else if (process.env["STAGENT_NONCE_DIR"]) {
      this.storageDir = path.resolve(process.env["STAGENT_NONCE_DIR"]);
      this.isDefaultCwdStorage = false;
    } else if (options?.repoRoot) {
      this.storageDir = path.resolve(
        options.repoRoot,
        DEFAULT_NONCE_STORAGE_DIR,
      );
      this.isDefaultCwdStorage = false;
    } else {
      this.storageDir = path.resolve(process.cwd(), DEFAULT_NONCE_STORAGE_DIR);
      this.isDefaultCwdStorage = true;
    }

    const autoRecover = options?.autoRecover ?? this.storageDir !== null;
    if (autoRecover && this.storageDir) {
      this.initFromDisk();
    }
  }

  public getStorageDir(): string | null {
    return this.storageDir;
  }

  /**
   * 从本地磁盘存储目录扫描恢复未消费 Nonce 与已消费记录
   */
  public initFromDisk(dir?: string): number {
    const targetDir = dir ? path.resolve(dir) : this.storageDir;
    if (!targetDir || !fs.existsSync(targetDir)) {
      return 0;
    }

    let recovered = 0;
    try {
      const files = fs.readdirSync(targetDir);
      for (const file of files) {
        // 排除临时文件，仅扫描 .json
        if (file.startsWith(".tmp-") || !file.endsWith(".json")) {
          continue;
        }

        const fullPath = path.join(targetDir, file);
        try {
          const raw = fs.readFileSync(fullPath, "utf8");
          const data = JSON.parse(raw);
          if (
            data &&
            typeof data.nonce === "string" &&
            typeof data.contract_id === "string" &&
            typeof data.contract_revision === "number" &&
            typeof data.session_id === "string" &&
            typeof data.worktree_root === "string" &&
            typeof data.created_at === "string" &&
            typeof data.consumed === "boolean"
          ) {
            const binding: WitnessNonceBinding = {
              nonce: data.nonce,
              contract_id: data.contract_id,
              contract_revision: data.contract_revision,
              session_id: data.session_id,
              worktree_root: data.worktree_root,
              created_at: data.created_at,
              consumed: data.consumed,
              ...(data.consumed_at ? { consumed_at: data.consumed_at } : {}),
            };
            this.nonces.set(binding.nonce, binding);
            recovered++;
          }
        } catch {
          // 容错忽略单个损坏文件，避免阻断整体启动
        }
      }
    } catch {
      // 容错返回已恢复计数
    }

    return recovered;
  }

  /**
   * 生成并登记一个新的可信 CSPRNG 随机 Nonce，并原子落盘持久化
   */
  public generateNonce(params: {
    contract_id: string;
    contract_revision: number;
    session_id: string;
    worktree_root: string;
  }): WitnessNonceBinding {
    if (!params.contract_id || params.contract_id.trim() === "") {
      throw new WitnessNonceError(
        "E_NONCE_PARAM_INVALID",
        "contract_id 不能为空",
      );
    }
    if (
      typeof params.contract_revision !== "number" ||
      params.contract_revision < 1
    ) {
      throw new WitnessNonceError(
        "E_NONCE_PARAM_INVALID",
        "contract_revision 必须为正整数",
      );
    }
    if (!params.session_id || params.session_id.trim() === "") {
      throw new WitnessNonceError(
        "E_NONCE_PARAM_INVALID",
        "session_id 不能为空",
      );
    }
    if (!params.worktree_root || params.worktree_root.trim() === "") {
      throw new WitnessNonceError(
        "E_NONCE_PARAM_INVALID",
        "worktree_root 不能为空",
      );
    }

    // 强制 CSPRNG 随机性（256-bit entropy）
    const nonce = crypto.randomBytes(32).toString("hex");

    const binding: WitnessNonceBinding = {
      nonce,
      contract_id: params.contract_id,
      contract_revision: params.contract_revision,
      session_id: params.session_id,
      worktree_root: normalizeWorktreePath(params.worktree_root),
      created_at: new Date().toISOString(),
      consumed: false,
    };

    this.nonces.set(nonce, binding);

    // 原子文件持久化（.stagent/security/nonces/[nonce].json）
    if (this.storageDir) {
      const filePath = path.join(this.storageDir, `${nonce}.json`);
      writeAtomic(filePath, JSON.stringify(binding, null, 2));
    }

    return binding;
  }

  /**
   * 核验并原子消费 Nonce（单次使用，重放即拒），并同步原子落盘持久化消费标记
   */
  public verifyAndConsume(params: {
    nonce: string | undefined | null;
    contract_id: string;
    contract_revision: number;
    worktree_root: string;
    session_id?: string | undefined;
  }): WitnessNonceBinding {
    if (
      !params.nonce ||
      typeof params.nonce !== "string" ||
      params.nonce.trim() === ""
    ) {
      throw new WitnessNonceError("E_NONCE_MISSING", "沙箱见证缺少 Nonce");
    }

    const binding = this.nonces.get(params.nonce);
    if (!binding) {
      throw new WitnessNonceError(
        "E_NONCE_NOT_FOUND",
        `未知或未登记的沙箱见证 Nonce: ${params.nonce}`,
      );
    }

    if (binding.consumed) {
      throw new WitnessNonceError(
        "E_NONCE_ALREADY_CONSUMED",
        `沙箱见证 Nonce 已被消费，拒绝重复使用/重放攻击: ${params.nonce}`,
      );
    }

    if (binding.contract_id !== params.contract_id) {
      throw new WitnessNonceError(
        "E_NONCE_CONTRACT_MISMATCH",
        `Nonce 合同绑定错配: 预期 ${params.contract_id}, 实际为 ${binding.contract_id}`,
      );
    }

    if (binding.contract_revision !== params.contract_revision) {
      throw new WitnessNonceError(
        "E_NONCE_REVISION_MISMATCH",
        `Nonce 合同版本绑定错配: 预期 ${params.contract_revision}, 实际为 ${binding.contract_revision}`,
      );
    }

    if (
      params.session_id !== undefined &&
      binding.session_id !== params.session_id
    ) {
      throw new WitnessNonceError(
        "E_NONCE_SESSION_MISMATCH",
        `Nonce 会话绑定错配: 预期 ${params.session_id}, 实际为 ${binding.session_id}`,
      );
    }

    const normWorktree = normalizeWorktreePath(params.worktree_root);
    if (binding.worktree_root !== normWorktree) {
      throw new WitnessNonceError(
        "E_NONCE_WORKTREE_MISMATCH",
        `Nonce 工作树路径错配: 预期 ${normWorktree}, 实际为 ${binding.worktree_root}`,
      );
    }

    // 原子标记已消费
    binding.consumed = true;
    binding.consumed_at = new Date().toISOString();

    // 磁盘强一致同步落盘已消费标记，严禁只存未消费项导致重启后放行重放
    if (this.storageDir) {
      const filePath = path.join(this.storageDir, `${binding.nonce}.json`);
      writeAtomic(filePath, JSON.stringify(binding, null, 2));
    }

    return binding;
  }

  public peek(nonce: string): WitnessNonceBinding | undefined {
    return this.nonces.get(nonce);
  }

  public size(): number {
    return this.nonces.size;
  }

  /**
   * 清空内存与关联磁盘文件
   */
  public clear(): void {
    this.nonces.clear();
    if (this.storageDir && fs.existsSync(this.storageDir)) {
      try {
        const files = fs.readdirSync(this.storageDir);
        for (const file of files) {
          if (file.endsWith(".json") || file.startsWith(".tmp-")) {
            try {
              fs.unlinkSync(path.join(this.storageDir, file));
            } catch {
              // ignore
            }
          }
        }
      } catch {
        // ignore
      }
    }
  }

  /**
   * TASK-P1.9: TTL/GC 清理策略（REC-P18-03）
   * 1. 已消费 Nonce：超过 consumedTtlMs（默认 24h）自动清理磁盘文件并移出内存；
   * 2. 未消费 Nonce：严格保证在未过期前绝不误删！仅在超过 unconsumedTtlMs（默认 7d）时清理；
   * 3. 磁盘残留临时文件（.tmp-*）：清理超过 1 小时的孤儿临时文件。
   */
  public pruneExpiredNonces(options?: {
    now?: number;
    consumedTtlMs?: number;
    unconsumedTtlMs?: number;
  }): {
    prunedCount: number;
    remainingCount: number;
    prunedNonces: string[];
  } {
    const now = options?.now ?? Date.now();
    const consumedTtlMs =
      options?.consumedTtlMs ?? DEFAULT_CONSUMED_NONCE_TTL_MS;
    const unconsumedTtlMs =
      options?.unconsumedTtlMs ?? DEFAULT_UNCONSUMED_NONCE_TTL_MS;

    const prunedNonces: string[] = [];

    for (const [nonce, binding] of this.nonces.entries()) {
      let shouldPrune = false;
      if (binding.consumed) {
        const consumedTime = binding.consumed_at
          ? new Date(binding.consumed_at).getTime()
          : new Date(binding.created_at).getTime();
        if (now - consumedTime >= consumedTtlMs) {
          shouldPrune = true;
        }
      } else {
        const createdTime = new Date(binding.created_at).getTime();
        if (now - createdTime >= unconsumedTtlMs) {
          shouldPrune = true;
        }
      }

      if (shouldPrune) {
        this.nonces.delete(nonce);
        prunedNonces.push(nonce);
        if (this.storageDir) {
          const filePath = path.join(this.storageDir, `${nonce}.json`);
          try {
            if (fs.existsSync(filePath)) {
              fs.unlinkSync(filePath);
            }
          } catch {
            // ignore
          }
        }
      }
    }

    // 清理孤儿 .tmp-* 临时文件
    if (this.storageDir && fs.existsSync(this.storageDir)) {
      try {
        const files = fs.readdirSync(this.storageDir);
        for (const f of files) {
          if (f.startsWith(".tmp-")) {
            const fullPath = path.join(this.storageDir, f);
            try {
              const stat = fs.statSync(fullPath);
              if (now - stat.mtimeMs > 3600_000) {
                fs.unlinkSync(fullPath);
              }
            } catch {
              // ignore
            }
          }
        }
      } catch {
        // ignore
      }
    }

    return {
      prunedCount: prunedNonces.length,
      remainingCount: this.nonces.size,
      prunedNonces,
    };
  }
}

let defaultStore: WitnessNonceStore | null = null;

export function getDefaultWitnessNonceStore(
  options?: WitnessNonceStoreOptions,
): WitnessNonceStore {
  if (!defaultStore) {
    defaultStore = new WitnessNonceStore(options);
  } else if (
    options?.repoRoot &&
    !options?.storageDir &&
    !process.env["STAGENT_NONCE_DIR"] &&
    defaultStore.isDefaultCwdStorage
  ) {
    // TASK-P1.12: 若既有 defaultStore 处于默认 process.cwd() 兜底态，且现在传入了明确的 repoRoot，
    // 自动平滑重绑定至 repoRoot 对应的 .stagent/security/nonces/ 目录并迁移/恢复
    defaultStore = new WitnessNonceStore(options);
  }
  return defaultStore;
}

export function resetDefaultWitnessNonceStore(
  options?: WitnessNonceStoreOptions,
): void {
  if (defaultStore) {
    defaultStore.clear();
  }
  defaultStore = new WitnessNonceStore(options);
}
