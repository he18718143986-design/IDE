/**
 * TASK-P1.50：MODEL_GATEWAY 最小切片 G2+C1+W1+E1（mock 实测）。
 *
 * - G2/W1：宿主代理精确域名白名单；放行/拒绝计数。
 * - C1：Key 只在网关；OpenHands adapter gateway 模式不注入 secretFiles；Docker 宿主剥离；executor omitVendorSecrets。
 * - E1：evidence.schema 接受网关见证字段；enrich 合并无凭据。
 * - DENY 默认：networkMode 仍只兑现 DENY→none；非 DENY 仍拒绝（不兑现 EXPLICIT_TARGETS）。
 * - 不调用真实供应商；不启现场 Daemon；box 无 Docker 时不做真容器探针。
 */
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  MODEL_GATEWAY_CONTAINER_SOCKET_PATH,
  MODEL_GATEWAY_SOCKET_ENV_KEY,
  ModelGatewayProxy,
  STAGENT_UPSTREAM_HOST_HEADER,
  isExactDomainAllowlisted,
  normalizeAllowlistDomain,
} from "../../daemon/worker/cli-host/model-gateway-proxy";
import {
  DockerContainerHost,
  type DockerModelGatewayOptions,
} from "../../daemon/worker/cli-host/docker-container-host";
import { splitContainerEnvAndSecrets } from "../../daemon/worker/sandbox/container-cli-executor";
import {
  createSandboxModelGatewayClient,
  createSandboxModelClientPlaceholder,
  E_SANDBOX_MODEL_CLIENT_PLACEHOLDER,
  enrichSandboxWitnessWithModelGateway,
} from "../../daemon/pipeline/orchestrator";
import { sandboxWitnessSchema } from "../../src/lib/evidence.schema";
import {
  containerSecretFile,
  type ContainerHostPort,
  type SandboxRunInput,
} from "../../daemon/worker/sandbox/container-host";
import { OpenHandsSandboxAdapter } from "../../daemon/worker/cli-host/openhands-adapter";

const TMP_DIRS: string[] = [];

afterEach(async () => {
  while (TMP_DIRS.length > 0) {
    const dir = TMP_DIRS.pop();
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  }
});

function tmpDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  TMP_DIRS.push(dir);
  return dir;
}

async function startMockUpstream(): Promise<{
  host: string;
  port: number;
  close: () => Promise<void>;
  requests: Array<{ auth?: string; url?: string; hostHeader?: string }>;
}> {
  const requests: Array<{ auth?: string; url?: string; hostHeader?: string }> =
    [];
  const server = http.createServer((req, res) => {
    const entry: { auth?: string; url?: string; hostHeader?: string } = {};
    if (typeof req.headers.authorization === "string") {
      entry.auth = req.headers.authorization;
    }
    if (typeof req.url === "string") entry.url = req.url;
    if (typeof req.headers.host === "string") {
      entry.hostHeader = req.headers.host;
    }
    requests.push(entry);
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true, mock: true }));
  });
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const addr = server.address();
  if (!addr || typeof addr === "string") {
    throw new Error("mock upstream failed to bind");
  }
  return {
    host: "127.0.0.1",
    port: addr.port,
    requests,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
      }),
  };
}

describe("TASK-P1.50 MODEL_GATEWAY G2+C1+W1+E1", () => {
  it("W1：域名精确匹配（拒绝后缀/子域）", () => {
    const allow = ["api.openai.com", "api.deepseek.com"];
    expect(isExactDomainAllowlisted("api.openai.com", allow)).toBe(true);
    expect(isExactDomainAllowlisted("API.OpenAI.COM", allow)).toBe(true);
    expect(isExactDomainAllowlisted("api.openai.com.", allow)).toBe(true);
    expect(isExactDomainAllowlisted("evil.api.openai.com", allow)).toBe(false);
    expect(isExactDomainAllowlisted("openai.com", allow)).toBe(false);
    expect(normalizeAllowlistDomain("Api.DeepSeek.Com.")).toBe(
      "api.deepseek.com",
    );
  });

  it("G2+W1+C1：经网关放行白名单 mock 上游；拒绝非白名单；Key 不出现在响应/见证", async () => {
    const upstream = await startMockUpstream();
    const secret = "sk-test-host-only-never-leak";
    const gateway = new ModelGatewayProxy({
      apiKey: secret,
      allowlist: ["127.0.0.1"],
      defaultUpstreamHost: "127.0.0.1",
      upstreamProtocol: "http",
      listen: { kind: "tcp", host: "127.0.0.1", port: 0 },
      forward: async (options, body) => {
        // 将「域名」127.0.0.1 转到 mock 端口（测试替身；生产走真实 DNS/443）
        return await new Promise((resolve, reject) => {
          const req = http.request(
            {
              host: "127.0.0.1",
              port: upstream.port,
              path: options.path,
              method: options.method,
              headers: options.headers,
            },
            (res) => {
              const chunks: Buffer[] = [];
              res.on("data", (c) =>
                chunks.push(typeof c === "string" ? Buffer.from(c) : c),
              );
              res.on("end", () =>
                resolve({
                  statusCode: res.statusCode ?? 502,
                  headers: res.headers,
                  body: Buffer.concat(chunks),
                }),
              );
            },
          );
          req.on("error", reject);
          if (body.length > 0) req.write(body);
          req.end();
        });
      },
    });
    const addr = await gateway.start();
    try {
      const [host, port] = addr.split(":");
      // allow
      const allowRes = await new Promise<{ status: number; body: string }>(
        (resolve, reject) => {
          const req = http.request(
            {
              host,
              port: Number(port),
              path: "/v1/models",
              method: "GET",
              headers: { [STAGENT_UPSTREAM_HOST_HEADER]: "127.0.0.1" },
            },
            (res) => {
              const chunks: Buffer[] = [];
              res.on("data", (c) =>
                chunks.push(typeof c === "string" ? Buffer.from(c) : c),
              );
              res.on("end", () =>
                resolve({
                  status: res.statusCode ?? 0,
                  body: Buffer.concat(chunks).toString("utf8"),
                }),
              );
            },
          );
          req.on("error", reject);
          req.end();
        },
      );
      expect(allowRes.status).toBe(200);
      expect(allowRes.body).toContain('"mock":true');
      expect(allowRes.body).not.toContain(secret);
      expect(upstream.requests[0]?.auth).toBe(`Bearer ${secret}`);

      // deny non-allowlisted domain
      const denyRes = await new Promise<{ status: number; body: string }>(
        (resolve, reject) => {
          const req = http.request(
            {
              host,
              port: Number(port),
              path: "/v1/models",
              method: "GET",
              headers: { [STAGENT_UPSTREAM_HOST_HEADER]: "evil.example.com" },
            },
            (res) => {
              const chunks: Buffer[] = [];
              res.on("data", (c) =>
                chunks.push(typeof c === "string" ? Buffer.from(c) : c),
              );
              res.on("end", () =>
                resolve({
                  status: res.statusCode ?? 0,
                  body: Buffer.concat(chunks).toString("utf8"),
                }),
              );
            },
          );
          req.on("error", reject);
          req.end();
        },
      );
      expect(denyRes.status).toBe(403);
      expect(denyRes.body).toContain("E_MODEL_GATEWAY_TARGET_DENIED");
      expect(denyRes.body).not.toContain(secret);

      const snap = gateway.getWitnessSnapshot();
      expect(snap.egress_via).toBe("model_gateway");
      expect(snap.network_policy).toBe("DENY");
      expect(snap.network_mode_effective).toBe("none");
      expect(snap.egress_allow_count).toBe(1);
      expect(snap.egress_deny_count).toBe(1);
      expect(snap.allowed_targets).toEqual(["127.0.0.1"]);
      expect(JSON.stringify(snap)).not.toContain(secret);
      expect(JSON.stringify(snap)).not.toContain("Bearer");
    } finally {
      await gateway.stop();
      await upstream.close();
    }
  });

  it("C1：omitVendorSecrets / Docker gateway 模式不把 Key 编进 docker argv", () => {
    const key = "sk-should-not-enter-container";
    const splitDefault = splitContainerEnvAndSecrets({
      PATH: "/usr/bin",
      LLM_API_KEY: key,
      LLM_BASE_URL: "http://model-gateway/",
    });
    expect(splitDefault.secretFiles.length).toBe(1);
    expect(splitDefault.plainEnv?.["LLM_BASE_URL"]).toBe(
      "http://model-gateway/",
    );

    const splitOmit = splitContainerEnvAndSecrets(
      {
        PATH: "/usr/bin",
        LLM_API_KEY: key,
        LLM_BASE_URL: "http://model-gateway/",
        STAGENT_MODEL_GATEWAY_SOCKET: MODEL_GATEWAY_CONTAINER_SOCKET_PATH,
      },
      { omitVendorSecrets: true },
    );
    expect(splitOmit.secretFiles).toEqual([]);
    expect(splitOmit.sensitiveValues).toContain(key);
    expect(splitOmit.plainEnv?.[MODEL_GATEWAY_SOCKET_ENV_KEY]).toBe(
      MODEL_GATEWAY_CONTAINER_SOCKET_PATH,
    );
    expect(JSON.stringify(splitOmit.plainEnv)).not.toContain(key);

    const dir = tmpDir("p150-host-");
    const sock = path.join(dir, "gw.sock");
    fs.writeFileSync(sock, "");
    const gw: DockerModelGatewayOptions = {
      hostSocketPath: sock,
      llmBaseUrl: "http://model-gateway/",
      stripVendorSecrets: true,
    };
    const host = new DockerContainerHost({
      forceAvailable: true,
      modelGateway: gw,
    });
    const work = path.join(dir, "wt");
    fs.mkdirSync(work);
    const args = host.buildArgs(
      {
        worktreeRoot: work,
        argv: ["true"],
        networkPolicy: "DENY",
        secretFiles: [containerSecretFile("LLM_API_KEY", key)],
        env: { LLM_BASE_URL: "http://model-gateway/" },
      },
      "stagent-sbx-test",
      [], // 模拟 C1 剥离后无物化 secret
    );
    const joined = args.join("\0");
    expect(joined).toContain("--network\0none");
    expect(joined).toContain(`${sock}:${MODEL_GATEWAY_CONTAINER_SOCKET_PATH}`);
    expect(joined).toContain(
      `${MODEL_GATEWAY_SOCKET_ENV_KEY}=${MODEL_GATEWAY_CONTAINER_SOCKET_PATH}`,
    );
    expect(joined).not.toContain(key);
    expect(joined).not.toContain("LLM_API_KEY=");

    // 非 DENY 仍拒绝（不兑现 EXPLICIT_TARGETS）
    expect(() =>
      host.buildArgs(
        {
          worktreeRoot: work,
          argv: ["true"],
          networkPolicy: "EXPLICIT_TARGETS",
          allowedTargets: ["api.openai.com"],
        },
        "stagent-sbx-test2",
      ),
    ).toThrow(/NETWORK_TARGET_NOT_ALLOWED|per-target egress/);
  });

  it("C1：run() 路径在 gateway 模式下剥离 secretFiles 后再物化", async () => {
    const dir = tmpDir("p150-run-");
    const sock = path.join(dir, "gw.sock");
    fs.writeFileSync(sock, "");
    const key = "sk-run-path-must-strip";
    const id64 = "a".repeat(64);
    const createCalls: string[][] = [];
    const startCalls: Array<{ command: string; args: string[] }> = [];
    const removeCalls: string[] = [];
    const host = new DockerContainerHost({
      forceAvailable: true,
      modelGateway: {
        hostSocketPath: sock,
        stripVendorSecrets: true,
        llmBaseUrl: "http://model-gateway/",
      },
      createSync: (args) => {
        createCalls.push(args);
        return { status: 0, stdout: `${id64}\n`, stderr: "" };
      },
      spawn: (opts) => {
        startCalls.push({ command: opts.command, args: opts.args });
        return {
          pid: 4242,
          lines: (async function* () {})(),
          exited: Promise.resolve({ code: 0, signal: null }),
          stop: async () => ({ via: "exit" as const, ms: 1 }),
          stderr: () => "",
        };
      },
      removeSync: (id) => {
        removeCalls.push(id);
        return { status: 0, stdout: "", stderr: "" };
      },
    });
    const work = path.join(dir, "wt");
    fs.mkdirSync(work);
    const outcome = await host.run({
      worktreeRoot: work,
      argv: ["true"],
      networkPolicy: "DENY",
      secretFiles: [containerSecretFile("LLM_API_KEY", key)],
    });
    expect(outcome.via).toBe("exit");

    // 保留原有断言：create argv 仍验证网络隔离 / 网关 socket / 不泄漏 Key
    expect(createCalls.length).toBe(1);
    const createArgv = createCalls[0]!.join("\0");
    expect(createArgv).toContain("--network\0none");
    expect(createArgv).not.toContain(key);
    expect(createArgv).toContain(MODEL_GATEWAY_SOCKET_ENV_KEY);

    // TASK #775 生命周期身份链断言
    expect(createCalls[0]![0]).toBe("create"); // 走 create，不是旧 run
    expect(createCalls[0]).not.toContain("--rm"); // 不再 run --rm
    expect(startCalls.length).toBe(1);
    expect(startCalls[0]!.command).toBe("docker");
    expect(startCalls[0]!.args).toEqual(["start", "--attach", id64]); // start 用 create 返回的同一 ID
    expect(removeCalls).toEqual([id64]); // rm 收到同一 ID
    expect(outcome.containerCleanup).toBe("removed");
  });

  it("C1：OpenHands adapter MODEL_GATEWAY 模式不把 Key 放进 sandboxInput", async () => {
    const key = "sk-openhands-must-not-enter";
    const calls: SandboxRunInput[] = [];
    const host: ContainerHostPort = {
      kind: "docker/stub",
      isAvailable: () => true,
      run: async (input) => {
        calls.push(input);
        return {
          exitCode: 0,
          stdout: "",
          stderr: "",
          via: "exit",
          durationMs: 1,
        };
      },
    };
    const adapter = new OpenHandsSandboxAdapter({
      host,
      apiKey: () => key,
      modelGateway: {
        enabled: true,
        llmBaseUrl: "http://model-gateway/",
        socketPath: MODEL_GATEWAY_CONTAINER_SOCKET_PATH,
      },
      runSandbox: async (_h, input) => {
        calls.push(input);
        return {
          exitCode: 0,
          stdout: "ok",
          stderr: "",
          via: "exit",
          durationMs: 1,
        };
      },
    });
    expect(adapter.isModelGatewayEnabled()).toBe(true);
    expect(adapter.secretFilesForKey(key)).toEqual([]);
    const env = adapter.containerEnv();
    expect(env["LLM_BASE_URL"]).toBe("http://model-gateway/");
    expect(env["STAGENT_MODEL_GATEWAY_SOCKET"]).toBe(
      MODEL_GATEWAY_CONTAINER_SOCKET_PATH,
    );
    expect(JSON.stringify(env)).not.toContain(key);
    expect(env["LLM_API_KEY"]).toBeUndefined();

    await adapter.run({
      worktree_root: tmpDir("p150-oh-"),
      system_prompt: "test",
      user_prompt: "test",
    } as never);

    expect(calls.length).toBe(1);
    const input = calls[0]!;
    expect(input.secretFiles ?? []).toEqual([]);
    expect(input.env?.["LLM_BASE_URL"]).toBe("http://model-gateway/");
    expect(JSON.stringify(input)).not.toContain(key);
    expect(input.networkPolicy ?? "DENY").toBe("DENY");
  });

  it("E1：schema 接受网关字段；enrich 不带入凭据；宿主客户端仍失败关闭", async () => {
    const base = {
      host_kind: "docker/test",
      via: "exit" as const,
      exit_code: 0,
      duration_ms: 1,
      worktree_root: "/tmp/wt",
    };
    const enriched = enrichSandboxWitnessWithModelGateway(base, {
      egress_via: "model_gateway",
      network_policy: "DENY",
      network_mode_effective: "none",
      gateway_address: "127.0.0.1:9",
      allowed_targets: ["api.openai.com"],
      egress_allow_count: 2,
      egress_deny_count: 1,
    });
    const parsed = sandboxWitnessSchema.parse(enriched);
    expect(parsed.egress_via).toBe("model_gateway");
    expect(parsed.egress_allow_count).toBe(2);
    expect(parsed.allowed_targets).toEqual(["api.openai.com"]);
    expect(JSON.stringify(parsed)).not.toMatch(/sk-|Bearer|api[_-]?key/i);

    const client = createSandboxModelGatewayClient("openhands-worker");
    await expect(client.generateChanges({} as never)).rejects.toMatchObject({
      code: E_SANDBOX_MODEL_CLIENT_PLACEHOLDER,
    });
    // 别名保持
    const alias = createSandboxModelClientPlaceholder("openhands-worker");
    await expect(alias.generateChanges({} as never)).rejects.toMatchObject({
      code: E_SANDBOX_MODEL_CLIENT_PLACEHOLDER,
    });
  });
});
