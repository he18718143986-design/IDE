/**
 * TASK-P1.33 集成测：意图编译超时后的就地重试与旅程协同（P133-P1 / P133-P2 / P133-P3 / P133-P4）。
 *
 * - POST /api/supervisor/turns 登记 → 模型超时 → GET /api/supervisor/intent/status 透出失败态与 retry_available
 * - 带 turn_id 的二次 journey 触发同批重编译：不重复登记、写出方案账本、journey 响应结构不变
 * - POST /api/supervisor/intent/retry 显式重试；鉴权 / 方法 / 宿主未创建三态
 */
import { describe, it, expect, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { safeRmSync } from "../helpers/tmp";
import { git } from "../helpers/git";
import { createDaemon, type StagentDaemon } from "../../daemon/server";
import type { IntentCompilerModelClient } from "../../daemon/supervisor/intent-compiler/compile-loop";
import { readSchemeLedger } from "../../daemon/supervisor/intent-compiler/scheme-ledger-store";
import { readTranscript } from "../../daemon/supervisor/intent-compiler/transcript-store";
import { TIMEOUT_RETRY_BANNER_TEXT } from "../../src/lib/journey/compiler-banners";

const USER_TEXT = "我要一个登录页";

type Step = "timeout" | "ok";

interface Env {
  repo: string;
  daemon: StagentDaemon;
  base: string;
  token: string;
  calls: () => number;
}

const envs: Env[] = [];

async function setup(script: Step[], port: number): Promise<Env> {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "stagent-p133-"));
  git(repo, ["init", "-q", "-b", "main"]);
  git(repo, ["config", "user.email", "t@example.com"]);
  git(repo, ["config", "user.name", "T"]);
  fs.mkdirSync(path.join(repo, "src"), { recursive: true });
  fs.writeFileSync(path.join(repo, "src", "a.ts"), "export const a = 1;\n");
  git(repo, ["add", "."]);
  git(repo, ["commit", "-q", "-m", "init"]);

  const queue = [...script];
  let calls = 0;
  const stub: IntentCompilerModelClient = {
    async generate(req) {
      calls += 1;
      const step = queue.shift() ?? "ok";
      if (step === "timeout") return { ok: false, reason: "canceled" };
      const from = req.enums.ub[0] ?? req.enums.ua[0] ?? "U1";
      return {
        ok: true,
        raw: {
          quotes: [{ qid: "q1", from, text: USER_TEXT }],
          ops: [
            {
              op: "upsert_module",
              source: "user_said",
              item: {
                id: "new:login",
                name: "登录页",
                purpose: "用户登录入口",
                user_visible: true,
                kind: "new",
                project_anchor: null,
              },
              evidence: [{ qid: "q1" }],
              revival: null,
            },
          ],
        },
        input_tokens: 10,
        output_tokens: 20,
        model_id: "stub-p133",
      };
    },
  };

  const daemon = createDaemon({
    repoRoot: repo,
    startPort: port,
    endPort: port + 9,
    enableCrashRecovery: false,
    intentCompilerModelClient: stub,
    intentCompilerSetTimeout: () => 1,
    intentCompilerClearTimeout: () => undefined,
  });
  const info = await daemon.start();
  const env: Env = {
    repo,
    daemon,
    base: `http://127.0.0.1:${info.port}`,
    token: daemon.getSessionToken() ?? "",
    calls: () => calls,
  };
  envs.push(env);
  return env;
}

afterEach(async () => {
  for (const env of envs.splice(0)) {
    try {
      if (env.daemon.isRunning) await env.daemon.stop();
    } catch {
      /* ignore */
    }
    try {
      safeRmSync(env.repo);
    } catch {
      /* ignore */
    }
  }
});

async function call(
  env: Env,
  method: string,
  pathname: string,
  body?: unknown,
  authorized = true,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const res = await fetch(`${env.base}${pathname}`, {
    method,
    headers: {
      ...(authorized ? { authorization: `Bearer ${env.token}` } : {}),
      "content-type": "application/json",
      connection: "close",
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await res.text();
  return {
    status: res.status,
    body: text ? (JSON.parse(text) as Record<string, unknown>) : {},
  };
}

/** 等编译循环真正结束（防抖 / 在途之外），flushForTest 之后再兜底轮询一次。 */
async function settle(env: Env): Promise<void> {
  await env.daemon.flushIntentCompilerForTest();
  const deadline = Date.now() + 5_000;
  while (Date.now() < deadline) {
    const s = env.daemon.getIntentCompilerStatsForTest()?.lastStatus;
    if (s !== "running" && s !== "debouncing") return;
    await new Promise((r) => setTimeout(r, 5));
  }
}

async function registerTurn(env: Env) {
  const reg = await call(env, "POST", "/api/supervisor/turns", {
    text: USER_TEXT,
  });
  expect(reg.status).toBe(201);
  return {
    turn_id: reg.body["turn_id"] as string,
    seq: reg.body["seq"] as number,
    turn_text_sha256: reg.body["turn_text_sha256"] as string,
  };
}

function userTurns(repo: string) {
  return (readTranscript(repo)?.turns ?? []).filter((t) => t.role === "user");
}

describe("TASK-P1.33 超时就地重试与旅程协同（Daemon 接线）", () => {
  it("P133-P2：超时 → 状态可读 → 带 turn_id 二次 journey 触发重编译；不重复登记、响应结构与首次成功路径一致", async () => {
    // 对照：首次即成功，带 turn_id 的 journey 不触发重试
    const control = await setup(["ok"], 4461);
    const ct = await registerTurn(control);
    await settle(control);
    expect(control.calls()).toBe(1);
    const controlJourney = await call(
      control,
      "POST",
      "/api/supervisor/journey",
      { message: USER_TEXT, ...ct },
    );
    expect(controlJourney.status).toBe(200);
    await settle(control);
    expect(control.calls()).toBe(1); // 首次成功路径 modelCalls 不变

    // 失败路径
    const env = await setup(["timeout", "ok"], 4475);
    const t = await registerTurn(env);
    await settle(env);
    expect(env.calls()).toBe(1);
    expect(readSchemeLedger(env.repo)).toBeNull();

    const status = await call(env, "GET", "/api/supervisor/intent/status");
    expect(status.status).toBe(200);
    expect(status.body).toMatchObject({
      host_ready: true,
      status: "rejected",
      failure_count: 1,
      pending_turns: 1,
      in_flight: false,
      retry_available: true,
      banner: TIMEOUT_RETRY_BANNER_TEXT,
    });
    expect(status.body["last_failure"]).toMatchObject({
      stage: "model",
      detail: "timeout",
      timeout: true,
    });
    const before = userTurns(env.repo);
    expect(before).toHaveLength(1);

    const journey = await call(env, "POST", "/api/supervisor/journey", {
      message: USER_TEXT,
      ...t,
    });
    expect(journey.status).toBe(200);
    // 响应结构与对照一致（键集合、分流结果）
    expect(Object.keys(journey.body).sort()).toEqual(
      Object.keys(controlJourney.body).sort(),
    );
    expect(journey.body["route"]).toBe(controlJourney.body["route"]);
    await settle(env);

    expect(env.calls()).toBe(2);
    // 不重复登记：用户回合仍 1 条，turn_id / seq 不变
    const after = userTurns(env.repo);
    expect(after).toHaveLength(1);
    expect(after[0]!.turn_id).toBe(t.turn_id);
    expect(after[0]!.seq).toBe(t.seq);
    // 方案账本写出
    const record = readSchemeLedger(env.repo);
    expect(record).not.toBeNull();
    expect(record!.state.draft.modules.some((m) => m.name === "登录页")).toBe(
      true,
    );
    const ok = await call(env, "GET", "/api/supervisor/intent/status");
    expect(ok.body).toMatchObject({
      status: "applied",
      failure_count: 0,
      last_failure: null,
      pending_turns: 0,
      retry_available: false,
      banner: null,
    });
  });

  it("P133-P1：POST /api/supervisor/intent/retry 显式重试同批并写出账本；成功后再重试 no-op", async () => {
    const env = await setup(["timeout", "ok"], 4489);
    await registerTurn(env);
    await settle(env);
    const r = await call(env, "POST", "/api/supervisor/intent/retry");
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ accepted: true, reason: "accepted" });
    await settle(env);
    expect(env.calls()).toBe(2);
    expect(readSchemeLedger(env.repo)).not.toBeNull();
    expect(userTurns(env.repo)).toHaveLength(1);
    const again = await call(env, "POST", "/api/supervisor/intent/retry");
    expect(again.body).toMatchObject({ accepted: false, reason: "no_pending" });
    await settle(env);
    expect(env.calls()).toBe(2);
  });

  it("P133-P3：鉴权、方法与宿主未创建时的只读空闲态", async () => {
    const env = await setup([], 4503);
    expect(
      (
        await call(
          env,
          "GET",
          "/api/supervisor/intent/status",
          undefined,
          false,
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await call(
          env,
          "POST",
          "/api/supervisor/intent/retry",
          undefined,
          false,
        )
      ).status,
    ).toBe(401);
    expect(
      (await call(env, "POST", "/api/supervisor/intent/status")).status,
    ).toBe(405);
    expect(
      (await call(env, "GET", "/api/supervisor/intent/retry")).status,
    ).toBe(405);
    const idle = await call(env, "GET", "/api/supervisor/intent/status");
    expect(idle.body).toMatchObject({
      host_ready: false,
      retry_available: false,
      banner: null,
    });
    // 只读：不为状态查询新建宿主
    expect(env.daemon.getIntentCompilerStatsForTest()).toBeNull();
    const noHost = await call(env, "POST", "/api/supervisor/intent/retry");
    expect(noHost.body).toMatchObject({
      accepted: false,
      reason: "no_pending",
    });
    expect(env.calls()).toBe(0);
  });
});
