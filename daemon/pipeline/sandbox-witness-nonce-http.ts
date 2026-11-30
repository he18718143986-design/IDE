/**
 * TASK-P1.18：Nonce HTTP 验收 / 运维探口的薄封装。
 *
 * 设计边界（红线）：
 * 1. 只调用已交付的 WitnessNonceStore 实例方法（generateNonce / verifyAndConsume / peek），
 *    不改库语义，不在库内补 control_mode 检查；
 * 2. 签发前必须按合同权威 worker_spec.control_mode 判断，仅 SANDBOX_ENFORCED 才调用
 *    generateNonce；GATEWAY_ENFORCED / 其他档位如实返回「当前档位不签发」，绝不伪造 Nonce；
 * 3. 不改编排器绿场不签发条件；请求体里的 control_mode 一律忽略，不得成为绕过通道；
 * 4. 本模块不负责 HTTP 鉴权（鉴权在 server.ts，仅主 sessionToken / isAuthorized，
 *    受限 mcpToken 不得通行）；
 * 5. 单机存储前提，不按 DES-P18-01 多机模型设计。
 */

import {
  WitnessNonceError,
  type WitnessNonceStore,
} from "./sandbox-witness-nonce";

export const NONCE_HTTP_ISSUE_PATH = "/api/nonce/issue";
export const NONCE_HTTP_CONSUME_PATH = "/api/nonce/consume";
export const NONCE_HTTP_QUERY_PATH = "/api/nonce/query";

export const E_NONCE_CONTROL_MODE_DENIES_ISSUE =
  "E_NONCE_CONTROL_MODE_DENIES_ISSUE";
export const E_NONCE_PROBE_CONTRACT_NOT_FOUND =
  "E_NONCE_PROBE_CONTRACT_NOT_FOUND";
export const E_NONCE_PROBE_PARAM_INVALID = "E_NONCE_PROBE_PARAM_INVALID";

export function isNonceProbePath(pathname: string): boolean {
  return pathname === "/api/nonce" || pathname.startsWith("/api/nonce/");
}

export type ContractControlModeLookup =
  | { found: false }
  | { found: true; control_mode: string; contract_revision: number };

export interface NonceProbeHttpResult {
  status: number;
  body: Record<string, unknown>;
}

export interface NonceProbeDispatchParams {
  pathname: string;
  body: unknown;
  store: WitnessNonceStore;
  lookupContract: (contractId: string) => ContractControlModeLookup;
}

function asRecord(body: unknown): Record<string, unknown> {
  if (body !== null && typeof body === "object" && !Array.isArray(body)) {
    return body as Record<string, unknown>;
  }
  return {};
}

function readString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function readNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

function mapWitnessError(err: unknown): NonceProbeHttpResult {
  if (err instanceof WitnessNonceError) {
    const status =
      err.code === "E_NONCE_ALREADY_CONSUMED" ||
      err.code === "E_NONCE_CONTRACT_MISMATCH" ||
      err.code === "E_NONCE_REVISION_MISMATCH" ||
      err.code === "E_NONCE_SESSION_MISMATCH" ||
      err.code === "E_NONCE_WORKTREE_MISMATCH"
        ? 409
        : err.code === "E_NONCE_NOT_FOUND"
          ? 404
          : 400;
    return {
      status,
      body: { error: err.message, code: err.code },
    };
  }
  return {
    status: 500,
    body: { error: err instanceof Error ? err.message : String(err) },
  };
}

export function dispatchNonceProbe(
  params: NonceProbeDispatchParams,
): NonceProbeHttpResult {
  if (params.pathname === NONCE_HTTP_ISSUE_PATH) {
    return issueNonceViaProbe(params);
  }
  if (params.pathname === NONCE_HTTP_CONSUME_PATH) {
    return consumeNonceViaProbe(params);
  }
  if (params.pathname === NONCE_HTTP_QUERY_PATH) {
    return queryNonceViaProbe(params);
  }
  return {
    status: 404,
    body: { error: "Not Found", path: params.pathname },
  };
}

export function issueNonceViaProbe(params: {
  body: unknown;
  store: WitnessNonceStore;
  lookupContract: (contractId: string) => ContractControlModeLookup;
}): NonceProbeHttpResult {
  const body = asRecord(params.body);
  const contract_id = readString(body["contract_id"]);
  const session_id = readString(body["session_id"]);
  const worktree_root = readString(body["worktree_root"]);
  const requestedRevision = readNumber(body["contract_revision"]);

  if (!contract_id || contract_id.trim() === "") {
    return {
      status: 400,
      body: {
        issued: false,
        code: E_NONCE_PROBE_PARAM_INVALID,
        error: "contract_id 不能为空",
      },
    };
  }
  if (!session_id || session_id.trim() === "") {
    return {
      status: 400,
      body: {
        issued: false,
        code: E_NONCE_PROBE_PARAM_INVALID,
        error: "session_id 不能为空",
      },
    };
  }
  if (!worktree_root || worktree_root.trim() === "") {
    return {
      status: 400,
      body: {
        issued: false,
        code: E_NONCE_PROBE_PARAM_INVALID,
        error: "worktree_root 不能为空",
      },
    };
  }

  const lookup = params.lookupContract(contract_id);
  if (!lookup.found) {
    return {
      status: 404,
      body: {
        issued: false,
        code: E_NONCE_PROBE_CONTRACT_NOT_FOUND,
        error: `合同不存在，拒绝签发: ${contract_id}`,
      },
    };
  }

  // 请求体 control_mode 一律忽略：签发条件只看合同权威档位。
  if (lookup.control_mode !== "SANDBOX_ENFORCED") {
    return {
      status: 409,
      body: {
        issued: false,
        code: E_NONCE_CONTROL_MODE_DENIES_ISSUE,
        error: "当前档位不签发 Nonce",
        control_mode: lookup.control_mode,
      },
    };
  }

  if (
    requestedRevision !== undefined &&
    requestedRevision !== lookup.contract_revision
  ) {
    return {
      status: 409,
      body: {
        issued: false,
        code: "E_NONCE_REVISION_MISMATCH",
        error: `合同版本与权威版本不一致: 请求 ${requestedRevision}, 权威 ${lookup.contract_revision}`,
        control_mode: lookup.control_mode,
      },
    };
  }

  const contract_revision = requestedRevision ?? lookup.contract_revision;

  try {
    const binding = params.store.generateNonce({
      contract_id,
      contract_revision,
      session_id,
      worktree_root,
    });
    return {
      status: 200,
      body: {
        issued: true,
        control_mode: lookup.control_mode,
        binding,
      },
    };
  } catch (err) {
    return mapWitnessError(err);
  }
}

export function consumeNonceViaProbe(params: {
  body: unknown;
  store: WitnessNonceStore;
}): NonceProbeHttpResult {
  const body = asRecord(params.body);
  const nonce = readString(body["nonce"]);
  const contract_id = readString(body["contract_id"]);
  const contract_revision = readNumber(body["contract_revision"]);
  const worktree_root = readString(body["worktree_root"]);
  const session_id = readString(body["session_id"]);

  if (!contract_id || contract_id.trim() === "") {
    return {
      status: 400,
      body: {
        consumed: false,
        code: E_NONCE_PROBE_PARAM_INVALID,
        error: "contract_id 不能为空",
      },
    };
  }
  if (typeof contract_revision !== "number") {
    return {
      status: 400,
      body: {
        consumed: false,
        code: E_NONCE_PROBE_PARAM_INVALID,
        error: "contract_revision 必须为数字",
      },
    };
  }
  if (!worktree_root || worktree_root.trim() === "") {
    return {
      status: 400,
      body: {
        consumed: false,
        code: E_NONCE_PROBE_PARAM_INVALID,
        error: "worktree_root 不能为空",
      },
    };
  }

  try {
    const binding = params.store.verifyAndConsume({
      nonce,
      contract_id,
      contract_revision,
      worktree_root,
      ...(session_id === undefined ? {} : { session_id }),
    });
    return {
      status: 200,
      body: {
        consumed: true,
        binding,
      },
    };
  } catch (err) {
    const mapped = mapWitnessError(err);
    return {
      status: mapped.status,
      body: { consumed: false, ...mapped.body },
    };
  }
}

export function queryNonceViaProbe(params: {
  body: unknown;
  store: WitnessNonceStore;
}): NonceProbeHttpResult {
  const body = asRecord(params.body);
  const nonce = readString(body["nonce"]);
  if (!nonce || nonce.trim() === "") {
    return {
      status: 400,
      body: {
        found: false,
        code: E_NONCE_PROBE_PARAM_INVALID,
        error: "nonce 不能为空",
      },
    };
  }

  const binding = params.store.peek(nonce);
  if (!binding) {
    return {
      status: 404,
      body: {
        found: false,
        code: "E_NONCE_NOT_FOUND",
        error: `未知或未登记的沙箱见证 Nonce`,
      },
    };
  }

  return {
    status: 200,
    body: {
      found: true,
      binding,
    },
  };
}
