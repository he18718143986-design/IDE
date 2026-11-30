import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

import { safeRmSync } from "../helpers/tmp";
import { createDaemon, type StagentDaemon } from "../../daemon/server";
import { ContractStore } from "../../daemon/pipeline/contract-store";
import { createContractDraft } from "../../src/lib/contract.schema";
import {
  WitnessNonceStore,
  getDefaultWitnessNonceStore,
  resetDefaultWitnessNonceStore,
} from "../../daemon/pipeline/sandbox-witness-nonce";
import {
  E_NONCE_CONTROL_MODE_DENIES_ISSUE,
  E_NONCE_PROBE_CONTRACT_NOT_FOUND,
  issueNonceViaProbe,
} from "../../daemon/pipeline/sandbox-witness-nonce-http";

/**
 * TASK-P1.18 Nonce HTTP 验收 / 运维探口。
 *
 * 覆盖：鉴权与越权拒绝（无凭证 / 错误凭证 / mcpToken）；
 * 绿场 GATEWAY_ENFORCED 不得经探口签发；请求体 control_mode 不能绕过；
 * SANDBOX_ENFORCED 受控签发后可查询 / 消费，已消费重放仍 fail-closed。
 *
 * 端口段登记：本文件使用 5230–5239（见 tests/unit/test-port-map.test.ts 守卫，区间互斥）。
 */

const PORT_RANGE = { startPort: 5230, endPort: 5239 } as const;

type JsonResponse<T> = { statusCode: number; body: T };

function requestJson<T>(
  url: string,
  options: {
    method?: string;
    token?: string | null;
    body?: unknown;
  } = {},
): Promise<JsonResponse<T>> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const headers: http.OutgoingHttpHeaders = {
      "content-type": "application/json",
    };
    if (options.token) {
      headers.authorization = `Bearer ${options.token}`;
    }
    const payload =
      options.body === undefined ? undefined : JSON.stringify(options.body);
    if (payload !== undefined) {
      headers["content-length"] = Buffer.byteLength(payload);
    }
    const req = http.request(
      {
        hostname: parsed.hostname,
        port: parsed.port,
        path: parsed.pathname,
        method: options.method ?? "POST",
        headers,
      },
      (res) => {
        let raw = "";
        res.on("data", (c) => (raw += c));
        res.on("end", () => {
          let body: T;
          try {
            body = raw ? (JSON.parse(raw) as T) : ({} as T);
          } catch {
            reject(new Error(`invalid JSON: ${raw}`));
            return;
          }
          resolve({ statusCode: res.statusCode ?? 0, body });
        });
      },
    );
    req.on("error", reject);
    if (payload !== undefined) {
      req.write(payload);
    }
    req.end();
  });
}

function saveDraft(
  repo: string,
  controlMode:
    "GATEWAY_ENFORCED" | "SANDBOX_ENFORCED" | "UNCONTROLLED_EXTERNAL",
) {
  const store = new ContractStore(repo);
  const draft = createContractDraft({
    title: `p118 ${controlMode}`,
    description: "TASK-P1.18 probe fixture",
    acceptanceCriteria: ["probe"],
    writablePaths: ["src/"],
    workerSpec: { control_mode: controlMode },
  });
  return store.save(draft);
}

describe("TASK-P1.18 Nonce HTTP 验收 / 运维探口", () => {
  let repo: string;
  let daemon: StagentDaemon | null = null;
  let baseUrl = "";

  beforeEach(async () => {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-p118-nonce-"));
    resetDefaultWitnessNonceStore({
      storageDir: path.join(repo, ".stagent", "security", "nonces"),
    });
    daemon = createDaemon({
      repoRoot: repo,
      startPort: PORT_RANGE.startPort,
      endPort: PORT_RANGE.endPort,
      persistenceGcIntervalMs: 0,
    });
    const info = await daemon.start();
    baseUrl = `http://127.0.0.1:${info.port}`;
  });

  afterEach(async () => {
    if (daemon?.isRunning) await daemon.stop();
    daemon = null;
    resetDefaultWitnessNonceStore({ storageDir: null });
    safeRmSync(repo);
  });

  it("无凭证、错误凭证与受限 mcpToken 访问探口均 401，不得签发", async () => {
    const contract = saveDraft(repo, "SANDBOX_ENFORCED");
    const payload = {
      contract_id: contract.contract_id,
      session_id: "s-unauth",
      worktree_root: path.join(repo, "wt"),
    };

    const noToken = await requestJson<{ error?: string; issued?: boolean }>(
      `${baseUrl}/api/nonce/issue`,
      { body: payload },
    );
    expect(noToken.statusCode).toBe(401);
    expect(noToken.body.error).toBe("Unauthorized");
    expect(noToken.body.issued).toBeUndefined();

    const badToken = await requestJson<{ error?: string }>(
      `${baseUrl}/api/nonce/issue`,
      { token: "definitely-not-a-session-token", body: payload },
    );
    expect(badToken.statusCode).toBe(401);
    expect(badToken.body.error).toBe("Unauthorized");

    const mcp = daemon!.getMcpToken() ?? "";
    expect(mcp.length).toBeGreaterThan(0);
    const mcpRes = await requestJson<{ error?: string; issued?: boolean }>(
      `${baseUrl}/api/nonce/issue`,
      { token: mcp, body: payload },
    );
    expect(mcpRes.statusCode).toBe(401);
    expect(mcpRes.body.error).toBe("Unauthorized");
    expect(mcpRes.body.issued).toBeUndefined();

    expect(getDefaultWitnessNonceStore({ repoRoot: repo }).size()).toBe(0);
  });

  it("绿场 GATEWAY_ENFORCED 调用签发探口如实返回当前档位不签发，且不伪造 Nonce", async () => {
    const contract = saveDraft(repo, "GATEWAY_ENFORCED");
    expect(contract.worker_spec.control_mode).toBe("GATEWAY_ENFORCED");
    const token = daemon!.getSessionToken() ?? "";
    const store = getDefaultWitnessNonceStore({ repoRoot: repo });
    const generateSpy = vi.spyOn(store, "generateNonce");

    const res = await requestJson<{
      issued?: boolean;
      code?: string;
      error?: string;
      control_mode?: string;
      binding?: { nonce?: string };
    }>(`${baseUrl}/api/nonce/issue`, {
      token,
      body: {
        contract_id: contract.contract_id,
        session_id: "s-green",
        worktree_root: path.join(repo, "wt"),
        // 请求体自称 SANDBOX_ENFORCED 也不得绕过权威档位
        control_mode: "SANDBOX_ENFORCED",
      },
    });

    expect(res.statusCode).toBe(409);
    expect(res.body.issued).toBe(false);
    expect(res.body.code).toBe(E_NONCE_CONTROL_MODE_DENIES_ISSUE);
    expect(res.body.error).toBe("当前档位不签发 Nonce");
    expect(res.body.control_mode).toBe("GATEWAY_ENFORCED");
    expect(res.body.binding).toBeUndefined();
    expect(generateSpy).not.toHaveBeenCalled();
    expect(store.size()).toBe(0);
  });

  it("合同不存在时签发探口 404，不签发", async () => {
    const token = daemon!.getSessionToken() ?? "";
    const res = await requestJson<{
      issued?: boolean;
      code?: string;
    }>(`${baseUrl}/api/nonce/issue`, {
      token,
      body: {
        contract_id: "contract_missing_p118",
        session_id: "s-missing",
        worktree_root: path.join(repo, "wt"),
      },
    });
    expect(res.statusCode).toBe(404);
    expect(res.body.issued).toBe(false);
    expect(res.body.code).toBe(E_NONCE_PROBE_CONTRACT_NOT_FOUND);
    expect(getDefaultWitnessNonceStore({ repoRoot: repo }).size()).toBe(0);
  });

  it("SANDBOX_ENFORCED 可受控签发、查询，消费后重放仍 fail-closed", async () => {
    const contract = saveDraft(repo, "SANDBOX_ENFORCED");
    const token = daemon!.getSessionToken() ?? "";
    const worktree_root = path.join(repo, "wt-sandbox");
    const session_id = "s-sandbox-p118";

    const issued = await requestJson<{
      issued?: boolean;
      control_mode?: string;
      binding?: {
        nonce: string;
        contract_id: string;
        contract_revision: number;
        consumed: boolean;
      };
    }>(`${baseUrl}/api/nonce/issue`, {
      token,
      body: {
        contract_id: contract.contract_id,
        session_id,
        worktree_root,
      },
    });
    expect(issued.statusCode).toBe(200);
    expect(issued.body.issued).toBe(true);
    expect(issued.body.control_mode).toBe("SANDBOX_ENFORCED");
    const nonce = issued.body.binding?.nonce;
    expect(typeof nonce).toBe("string");
    expect(nonce!.length).toBeGreaterThan(0);
    expect(issued.body.binding?.consumed).toBe(false);
    expect(issued.body.binding?.contract_id).toBe(contract.contract_id);
    expect(issued.body.binding?.contract_revision).toBe(
      contract.contract_revision,
    );

    const queried = await requestJson<{
      found?: boolean;
      binding?: { nonce: string; consumed: boolean };
    }>(`${baseUrl}/api/nonce/query`, {
      token,
      body: { nonce },
    });
    expect(queried.statusCode).toBe(200);
    expect(queried.body.found).toBe(true);
    expect(queried.body.binding?.nonce).toBe(nonce);
    expect(queried.body.binding?.consumed).toBe(false);

    const consumeBody = {
      nonce,
      contract_id: contract.contract_id,
      contract_revision: contract.contract_revision,
      worktree_root,
      session_id,
    };
    const consumed = await requestJson<{
      consumed?: boolean;
      binding?: { consumed: boolean };
    }>(`${baseUrl}/api/nonce/consume`, {
      token,
      body: consumeBody,
    });
    expect(consumed.statusCode).toBe(200);
    expect(consumed.body.consumed).toBe(true);
    expect(consumed.body.binding?.consumed).toBe(true);

    const replay = await requestJson<{
      consumed?: boolean;
      code?: string;
    }>(`${baseUrl}/api/nonce/consume`, {
      token,
      body: consumeBody,
    });
    expect(replay.statusCode).toBe(409);
    expect(replay.body.consumed).toBe(false);
    expect(replay.body.code).toBe("E_NONCE_ALREADY_CONSUMED");
  });

  it("mcpToken 同样不能查询或消费", async () => {
    const contract = saveDraft(repo, "SANDBOX_ENFORCED");
    const session = daemon!.getSessionToken() ?? "";
    const mcp = daemon!.getMcpToken() ?? "";
    const issued = await requestJson<{ binding?: { nonce: string } }>(
      `${baseUrl}/api/nonce/issue`,
      {
        token: session,
        body: {
          contract_id: contract.contract_id,
          session_id: "s-mcp-block",
          worktree_root: path.join(repo, "wt"),
        },
      },
    );
    const nonce = issued.body.binding?.nonce;
    expect(issued.statusCode).toBe(200);
    expect(nonce).toBeTruthy();

    const query = await requestJson<{ error?: string }>(
      `${baseUrl}/api/nonce/query`,
      { token: mcp, body: { nonce } },
    );
    expect(query.statusCode).toBe(401);
    expect(query.body.error).toBe("Unauthorized");

    const consume = await requestJson<{ error?: string; consumed?: boolean }>(
      `${baseUrl}/api/nonce/consume`,
      {
        token: mcp,
        body: {
          nonce,
          contract_id: contract.contract_id,
          contract_revision: contract.contract_revision,
          worktree_root: path.join(repo, "wt"),
        },
      },
    );
    expect(consume.statusCode).toBe(401);
    expect(consume.body.error).toBe("Unauthorized");
    expect(consume.body.consumed).toBeUndefined();
  });
});

describe("TASK-P1.18 探口薄封装：绿场与重放（不经 HTTP）", () => {
  let store: WitnessNonceStore;

  beforeEach(() => {
    store = new WitnessNonceStore({ storageDir: null });
  });

  it("非 SANDBOX_ENFORCED 不调用 generateNonce，并回传权威档位", () => {
    const generateSpy = vi.spyOn(store, "generateNonce");
    const gateway = issueNonceViaProbe({
      store,
      lookupContract: () => ({
        found: true,
        control_mode: "GATEWAY_ENFORCED",
        contract_revision: 1,
      }),
      body: {
        contract_id: "c-green",
        session_id: "s-1",
        worktree_root: "/tmp/wt",
        control_mode: "SANDBOX_ENFORCED",
      },
    });
    expect(gateway.status).toBe(409);
    expect(gateway.body["issued"]).toBe(false);
    expect(gateway.body["code"]).toBe(E_NONCE_CONTROL_MODE_DENIES_ISSUE);
    expect(gateway.body["control_mode"]).toBe("GATEWAY_ENFORCED");
    expect(generateSpy).not.toHaveBeenCalled();

    const uncontrolled = issueNonceViaProbe({
      store,
      lookupContract: () => ({
        found: true,
        control_mode: "UNCONTROLLED_EXTERNAL",
        contract_revision: 1,
      }),
      body: {
        contract_id: "c-uncontrolled",
        session_id: "s-1",
        worktree_root: "/tmp/wt",
      },
    });
    expect(uncontrolled.status).toBe(409);
    expect(uncontrolled.body["code"]).toBe(E_NONCE_CONTROL_MODE_DENIES_ISSUE);
    expect(uncontrolled.body["control_mode"]).toBe("UNCONTROLLED_EXTERNAL");
    expect(generateSpy).not.toHaveBeenCalled();
    expect(store.size()).toBe(0);
  });
});
