/**
 * TASK-P1.50 · MODEL_GATEWAY 最小切片（G2 + C1 + W1）
 *
 * Daemon / cli-host 宿主侧模型代理：
 * - G2：在宿主听 loopback TCP 或 Unix socket；容器经网关地址访问上游，不见供应商直连。
 * - C1：供应商 Key 只留在本进程（宿主 env/配置注入）；永不写入 Evidence / 日志 / 见证。
 * - W1：域名级精确匹配白名单；非白名单一律拒绝并计数。
 *
 * 实现只用 Node 内置 `http` / `https` / `net` / `fs`，不引入代理库。
 * 本文件不是 MCP `daemon/mcp/gateway.ts`（ScopedWorktreeGateway）。
 *
 * 诚实边界：
 * - 不兑现 `EXPLICIT_TARGETS`（阶段 4）；
 * - 不改 Docker `DENY→NetworkMode=none` 默认；
 * - 不宣称 MODEL_GATEWAY 已完全建立（仅最小切片）。
 */
import http from "node:http";
import https from "node:https";
import fs from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

/** 上游目标解析：优先请求头，其次构造默认上游。 */
export const STAGENT_UPSTREAM_HOST_HEADER = "x-stagent-upstream-host";

/** 容器内约定的网关 Unix socket 挂载点（与 DockerContainerHost 默认一致）。 */
export const MODEL_GATEWAY_CONTAINER_SOCKET_PATH = "/run/model-gateway/sock";

/** 容器内指向 socket 的普通 Env 键（指针，不是密钥）。 */
export const MODEL_GATEWAY_SOCKET_ENV_KEY = "STAGENT_MODEL_GATEWAY_SOCKET";

export type ModelGatewayListen =
  | { kind: "tcp"; host?: string; port?: number }
  | { kind: "unix"; socketPath: string };

export interface ModelGatewayProxyOptions {
  /**
   * 供应商 API Key（宿主侧）。禁止写入日志、Evidence、见证快照。
   * 空字符串视为未配置——任何放行转发都会以 503 失败关闭。
   */
  apiKey: string;
  /** W1：域名级精确匹配白名单（比较前规范化为小写，去掉尾点）。 */
  allowlist: readonly string[];
  /** 监听地址：loopback TCP（默认 127.0.0.1:0）或 Unix socket。 */
  listen?: ModelGatewayListen;
  /**
   * 当请求未带 `X-Stagent-Upstream-Host` 时使用的默认上游域名。
   * 必须已在 allowlist 中；否则启动即抛错。
   */
  defaultUpstreamHost?: string;
  /** 上游协议，默认 https。测试可改 http 指向 mock。 */
  upstreamProtocol?: "https" | "http";
  /** 注入 Authorization 头的方案；默认 Bearer。 */
  authScheme?: "Bearer" | "Raw";
  /** 可选：覆盖出站 request 实现（单测注入 mock upstream）。 */
  forward?: (
    options: {
      protocol: "https" | "http";
      hostname: string;
      path: string;
      method: string;
      headers: http.OutgoingHttpHeaders;
    },
    body: Buffer,
  ) => Promise<{
    statusCode: number;
    headers: http.IncomingHttpHeaders;
    body: Buffer;
  }>;
}

export interface ModelGatewayWitnessSnapshot {
  /** E1：出站经由 */
  egress_via: "model_gateway";
  /** 合同/默认网络策略口径（IP 仍 DENY；网关为额外 IPC） */
  network_policy: "DENY";
  /** Docker 层有效网络模式（本切片保持 none） */
  network_mode_effective: "none";
  /** 网关地址（socket 路径或 host:port；不含凭据） */
  gateway_address: string;
  /** 白名单域名副本（不含路径/方法） */
  allowed_targets: string[];
  /** 白名单命中次数（放行转发） */
  egress_allow_count: number;
  /** 白名单拒绝次数 */
  egress_deny_count: number;
}

export class ModelGatewayProxyError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(`[${code}] ${message}`);
    this.name = "ModelGatewayProxyError";
    this.code = code;
  }
}

/** 规范化域名：小写、去尾点；不做 DNS 解析、不剥端口以外的变换。 */
export function normalizeAllowlistDomain(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (trimmed.endsWith(".")) return trimmed.slice(0, -1);
  return trimmed;
}

/** W1：精确匹配（规范化后全等）；禁止后缀/通配。 */
export function isExactDomainAllowlisted(
  host: string,
  allowlist: readonly string[],
): boolean {
  const normalized = normalizeAllowlistDomain(host);
  if (normalized.length === 0) return false;
  // 若误带端口，只取主机名部分再比（端口不是 W1 域名本体）。
  const hostname = normalized.includes(":")
    ? normalized.slice(0, normalized.indexOf(":"))
    : normalized;
  const allowed = new Set(
    allowlist
      .map((d) => normalizeAllowlistDomain(d))
      .filter((d) => d.length > 0),
  );
  return allowed.has(hostname);
}

function redactHeadersForForward(
  incoming: http.IncomingHttpHeaders,
): http.OutgoingHttpHeaders {
  const out: http.OutgoingHttpHeaders = {};
  for (const [key, value] of Object.entries(incoming)) {
    const lower = key.toLowerCase();
    if (
      lower === "host" ||
      lower === "connection" ||
      lower === "content-length" ||
      lower === "authorization" ||
      lower === "proxy-authorization" ||
      lower === STAGENT_UPSTREAM_HOST_HEADER
    ) {
      continue;
    }
    out[key] = value;
  }
  return out;
}

function readRequestBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer | string) => {
      chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function defaultForward(
  options: {
    protocol: "https" | "http";
    hostname: string;
    path: string;
    method: string;
    headers: http.OutgoingHttpHeaders;
  },
  body: Buffer,
): Promise<{
  statusCode: number;
  headers: http.IncomingHttpHeaders;
  body: Buffer;
}> {
  const transport = options.protocol === "https" ? https : http;
  return new Promise((resolve, reject) => {
    const upstream = transport.request(
      {
        protocol: options.protocol === "https" ? "https:" : "http:",
        hostname: options.hostname,
        path: options.path,
        method: options.method,
        headers: options.headers,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer | string) => {
          chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
        });
        res.on("end", () => {
          resolve({
            statusCode: res.statusCode ?? 502,
            headers: res.headers,
            body: Buffer.concat(chunks),
          });
        });
      },
    );
    upstream.on("error", reject);
    if (body.length > 0) upstream.write(body);
    upstream.end();
  });
}

export class ModelGatewayProxy {
  private readonly apiKey: string;
  private readonly allowlist: string[];
  private readonly defaultUpstreamHost: string | undefined;
  private readonly upstreamProtocol: "https" | "http";
  private readonly authScheme: "Bearer" | "Raw";
  private readonly forwardImpl: NonNullable<
    ModelGatewayProxyOptions["forward"]
  >;
  private readonly listen: ModelGatewayListen;
  private server: http.Server | undefined;
  private gatewayAddress = "";
  private allowCount = 0;
  private denyCount = 0;

  constructor(options: ModelGatewayProxyOptions) {
    if (!Array.isArray(options.allowlist) || options.allowlist.length === 0) {
      throw new ModelGatewayProxyError(
        "E_MODEL_GATEWAY_ALLOWLIST_EMPTY",
        "MODEL_GATEWAY require a non-empty exact-domain allowlist (W1)",
      );
    }
    this.apiKey = options.apiKey;
    this.allowlist = options.allowlist.map(normalizeAllowlistDomain);
    this.defaultUpstreamHost =
      options.defaultUpstreamHost === undefined
        ? undefined
        : normalizeAllowlistDomain(options.defaultUpstreamHost);
    if (
      this.defaultUpstreamHost !== undefined &&
      !isExactDomainAllowlisted(this.defaultUpstreamHost, this.allowlist)
    ) {
      throw new ModelGatewayProxyError(
        "E_MODEL_GATEWAY_DEFAULT_NOT_ALLOWLISTED",
        "defaultUpstreamHost must be an exact allowlist member (W1)",
      );
    }
    this.upstreamProtocol = options.upstreamProtocol ?? "https";
    this.authScheme = options.authScheme ?? "Bearer";
    this.forwardImpl = options.forward ?? defaultForward;
    this.listen = options.listen ?? { kind: "tcp", host: "127.0.0.1", port: 0 };
  }

  /** 当前见证快照（无凭据、无请求/响应体）。 */
  getWitnessSnapshot(): ModelGatewayWitnessSnapshot {
    return {
      egress_via: "model_gateway",
      network_policy: "DENY",
      network_mode_effective: "none",
      gateway_address: this.gatewayAddress,
      allowed_targets: [...this.allowlist],
      egress_allow_count: this.allowCount,
      egress_deny_count: this.denyCount,
    };
  }

  getAddress(): string {
    return this.gatewayAddress;
  }

  async start(): Promise<string> {
    if (this.server) return this.gatewayAddress;

    const server = http.createServer((req, res) => {
      void this.handle(req, res);
    });

    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      if (this.listen.kind === "unix") {
        const socketPath = this.listen.socketPath;
        try {
          if (fs.existsSync(socketPath)) fs.unlinkSync(socketPath);
        } catch {
          // 启动失败由 listen error 呈现
        }
        server.listen(socketPath, () => {
          this.gatewayAddress = `unix:${socketPath}`;
          resolve();
        });
      } else {
        const host = this.listen.host ?? "127.0.0.1";
        const port = this.listen.port ?? 0;
        server.listen(port, host, () => {
          const addr = server.address() as AddressInfo;
          this.gatewayAddress = `${addr.address}:${addr.port}`;
          resolve();
        });
      }
    });

    this.server = server;
    return this.gatewayAddress;
  }

  async stop(): Promise<void> {
    const server = this.server;
    if (!server) return;
    this.server = undefined;
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
    if (this.listen.kind === "unix") {
      try {
        if (fs.existsSync(this.listen.socketPath)) {
          fs.unlinkSync(this.listen.socketPath);
        }
      } catch {
        // best-effort
      }
    }
  }

  private resolveUpstreamHost(req: IncomingMessage): string | undefined {
    const headerRaw = req.headers[STAGENT_UPSTREAM_HOST_HEADER];
    const header =
      typeof headerRaw === "string"
        ? headerRaw
        : Array.isArray(headerRaw)
          ? headerRaw[0]
          : undefined;
    if (header !== undefined && header.trim().length > 0) {
      return normalizeAllowlistDomain(header);
    }
    return this.defaultUpstreamHost;
  }

  private async handle(
    req: IncomingMessage,
    res: ServerResponse,
  ): Promise<void> {
    try {
      const upstreamHost = this.resolveUpstreamHost(req);
      if (upstreamHost === undefined || upstreamHost.length === 0) {
        this.denyCount += 1;
        res.writeHead(400, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            error: "E_MODEL_GATEWAY_UPSTREAM_HOST_REQUIRED",
            message:
              "missing X-Stagent-Upstream-Host and no defaultUpstreamHost configured",
          }),
        );
        return;
      }

      if (!isExactDomainAllowlisted(upstreamHost, this.allowlist)) {
        this.denyCount += 1;
        res.writeHead(403, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            error: "E_MODEL_GATEWAY_TARGET_DENIED",
            message: "upstream host is not on the exact-domain allowlist (W1)",
            host: upstreamHost,
          }),
        );
        return;
      }

      if (this.apiKey.length === 0) {
        // 白名单命中但无 Key：不计 allow（未真正转发），以失败关闭。
        res.writeHead(503, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            error: "E_MODEL_GATEWAY_API_KEY_MISSING",
            message:
              "vendor API key is not configured on the host gateway (C1)",
          }),
        );
        return;
      }

      const body = await readRequestBody(req);
      const pathWithQuery = req.url && req.url.length > 0 ? req.url : "/";
      const headers = redactHeadersForForward(req.headers);
      headers.host = upstreamHost;
      headers.authorization =
        this.authScheme === "Bearer" ? `Bearer ${this.apiKey}` : this.apiKey;
      if (body.length > 0) {
        headers["content-length"] = body.length;
      }

      const upstream = await this.forwardImpl(
        {
          protocol: this.upstreamProtocol,
          hostname: upstreamHost,
          path: pathWithQuery,
          method: req.method ?? "GET",
          headers,
        },
        body,
      );

      this.allowCount += 1;

      const responseHeaders: http.OutgoingHttpHeaders = {};
      for (const [key, value] of Object.entries(upstream.headers)) {
        const lower = key.toLowerCase();
        if (
          lower === "transfer-encoding" ||
          lower === "connection" ||
          lower === "content-length"
        ) {
          continue;
        }
        responseHeaders[key] = value;
      }
      responseHeaders["content-length"] = upstream.body.length;
      res.writeHead(upstream.statusCode, responseHeaders);
      res.end(upstream.body);
    } catch {
      // 不把上游错误细节里可能夹带的敏感信息回传；统一 502。
      if (!res.headersSent) {
        res.writeHead(502, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            error: "E_MODEL_GATEWAY_UPSTREAM_FAILED",
            message: "upstream forward failed",
          }),
        );
      } else {
        res.end();
      }
    }
  }
}

/**
 * 从宿主环境组装网关选项（C1：Key 只来自宿主 env）。
 * 不读取、不返回容器侧路径；调用方负责 start/stop。
 *
 * 环境变量：
 * - `STAGENT_MODEL_GATEWAY_API_KEY` 或回退 `OPENAI_API_KEY` / `LLM_API_KEY`（仅宿主）
 * - `STAGENT_MODEL_GATEWAY_ALLOWLIST`：逗号分隔域名
 * - `STAGENT_MODEL_GATEWAY_DEFAULT_HOST`：可选默认上游
 * - `STAGENT_MODEL_GATEWAY_LISTEN`：`tcp:127.0.0.1:0` 或 `unix:/path/sock`
 */
export function modelGatewayOptionsFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): ModelGatewayProxyOptions {
  const apiKey =
    env["STAGENT_MODEL_GATEWAY_API_KEY"] ??
    env["OPENAI_API_KEY"] ??
    env["LLM_API_KEY"] ??
    "";
  const allowlist = (env["STAGENT_MODEL_GATEWAY_ALLOWLIST"] ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  const defaultUpstreamHost = env["STAGENT_MODEL_GATEWAY_DEFAULT_HOST"];
  const listenRaw = env["STAGENT_MODEL_GATEWAY_LISTEN"] ?? "tcp:127.0.0.1:0";
  let listen: ModelGatewayListen;
  if (listenRaw.startsWith("unix:")) {
    listen = { kind: "unix", socketPath: listenRaw.slice("unix:".length) };
  } else if (listenRaw.startsWith("tcp:")) {
    const rest = listenRaw.slice("tcp:".length);
    const lastColon = rest.lastIndexOf(":");
    const host = lastColon === -1 ? "127.0.0.1" : rest.slice(0, lastColon);
    const port = Number(lastColon === -1 ? rest : rest.slice(lastColon + 1));
    listen = {
      kind: "tcp",
      host: host.length > 0 ? host : "127.0.0.1",
      port: Number.isFinite(port) ? port : 0,
    };
  } else {
    throw new ModelGatewayProxyError(
      "E_MODEL_GATEWAY_LISTEN_INVALID",
      "STAGENT_MODEL_GATEWAY_LISTEN must be tcp:host:port or unix:/path",
    );
  }
  return {
    apiKey,
    allowlist,
    listen,
    ...(defaultUpstreamHost === undefined || defaultUpstreamHost.length === 0
      ? {}
      : { defaultUpstreamHost }),
  };
}
