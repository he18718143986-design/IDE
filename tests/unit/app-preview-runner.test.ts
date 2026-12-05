import { randomBytes } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { safeRmSync } from "../helpers/tmp";
import {
  canBindPort,
  findStaticPreviewRoot,
  NO_PREVIEW_PLAIN_MESSAGE,
  pickPreviewCommand,
  resolvePreviewNpmLauncher,
  startAppPreview,
  stopAppPreview,
  waitReady,
  type AppPreviewHandle,
} from "../../daemon/supervisor/preview/app-runner";
import { findAvailablePort } from "../../daemon/core/port-finder";
import { REAL_PREVIEW_PORT_RANGE } from "../../daemon/supervisor/preview/types";

/**
 * TASK-L.5：真实预览 runner 单测。
 * 夹具用最小 Node HTTP 服务，不依赖 Vite / 框架。
 */

const tmpRoots: string[] = [];
const running: AppPreviewHandle[] = [];
const usedPorts: number[] = [];

const PREVIEW_PROBE_HEADER = "x-stagent-preview-probe";

function newProbeToken(): string {
  return randomBytes(8).toString("hex");
}

function newRepo(): string {
  const base = path.join(process.cwd(), ".tmp", "unit-app-preview");
  fs.mkdirSync(base, { recursive: true });
  const dir = fs.mkdtempSync(path.join(base, "case-"));
  tmpRoots.push(dir);
  return dir;
}

function writePkg(
  dir: string,
  scripts: Record<string, string>,
  serverSource?: string,
): void {
  fs.writeFileSync(
    path.join(dir, "package.json"),
    JSON.stringify(
      { name: "preview-fixture", private: true, scripts },
      null,
      2,
    ),
    "utf8",
  );
  if (serverSource) {
    fs.writeFileSync(path.join(dir, "server.cjs"), serverSource, "utf8");
  }
}

/** 读 PORT 并监听；任意 GET 回 200，并带上来源探测头 */
function listeningServerSource(token: string): string {
  return `
const http = require("node:http");
const port = Number(process.env.PORT);
if (!Number.isInteger(port) || port <= 0) {
  console.error("PORT missing");
  process.exit(2);
}
const server = http.createServer((req, res) => {
  res.writeHead(200, {
    "content-type": "text/plain; charset=utf-8",
    "${PREVIEW_PROBE_HEADER}": ${JSON.stringify(token)},
  });
  res.end("preview-ok");
});
server.listen(port, "127.0.0.1", () => {
  console.error("listening on " + port);
});
`;
}

async function waitUntilPortFree(
  port: number,
  timeoutMs = 5_000,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await canBindPort(port)) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
}

async function allocatePreviewPort(): Promise<number> {
  const deadline = Date.now() + 5_000;
  while (Date.now() < deadline) {
    const port = await findAvailablePort({
      host: "127.0.0.1",
      startPort: REAL_PREVIEW_PORT_RANGE.start,
      endPort: REAL_PREVIEW_PORT_RANGE.end,
    });
    if (await canBindPort(port)) {
      usedPorts.push(port);
      return port;
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error("无法在 4200～4210 分配到已释放的预览端口");
}

/** 不监听端口，只往 stderr 打日志并挂起 */
const HANGING_SERVER = `
console.error("fixture-stderr-tail: not listening on purpose");
setInterval(() => {}, 60_000);
`;

afterEach(async () => {
  while (running.length > 0) {
    const h = running.pop();
    if (h) {
      try {
        await stopAppPreview(h);
      } catch {
        // ignore
      }
    }
  }
  const ports = usedPorts.splice(0);
  for (const port of ports) {
    await waitUntilPortFree(port);
  }
  for (const dir of tmpRoots.splice(0)) {
    safeRmSync(dir);
  }
});

/**
 * Windows CI 历史：旧 npm.cmd + spawnManaged(shell:false) → spawn EINVAL（P-455/P-458）。
 * TASK-P1.43 后 pickPreviewCommand 恒返回裸名 npm，startAppPreview 经
 * resolvePreviewNpmLauncher 在 win32 改写为 node+cli.js；本夹具仍直接用 node
 * 启动 server.cjs，独立验证 waitReady/stop（不依赖本机 npm）。
 */
function nodeServerCommand(
  dir: string,
  script: "dev" | "start" | "preview" = "dev",
): { script: typeof script; command: string; args: string[] } {
  return {
    script,
    command: process.execPath,
    args: [path.join(dir, "server.cjs")],
  };
}

describe("app-preview-runner（TASK-L.5）", () => {
  describe("pickPreviewCommand", () => {
    it("有 dev 时取 dev", () => {
      const dir = newRepo();
      writePkg(dir, { dev: "node server.cjs", start: "node server.cjs" });
      const picked = pickPreviewCommand(dir);
      expect(picked?.script).toBe("dev");
      expect(picked?.args).toEqual(["run", "dev"]);
      // TASK-P1.43：恒裸名 npm，不再返回 npm.cmd
      expect(picked?.command).toBe("npm");
      expect(picked?.command.toLowerCase().endsWith(".cmd")).toBe(false);
    });

    it("只有 start 时取 start", () => {
      const dir = newRepo();
      writePkg(dir, { start: "node server.cjs", test: "echo hi" });
      const picked = pickPreviewCommand(dir);
      expect(picked?.script).toBe("start");
    });

    it("只有 preview 时取 preview", () => {
      const dir = newRepo();
      writePkg(dir, { preview: "node server.cjs" });
      expect(pickPreviewCommand(dir)?.script).toBe("preview");
    });

    it("都没有返回 null", () => {
      const dir = newRepo();
      writePkg(dir, { test: "echo hi", build: "echo build" });
      expect(pickPreviewCommand(dir)).toBeNull();
    });

    it("无 package.json 返回 null", () => {
      const dir = newRepo();
      expect(pickPreviewCommand(dir)).toBeNull();
    });
  });

  describe("resolvePreviewNpmLauncher（TASK-P1.43）", () => {
    const fakeExec = "C:\\Program Files\\nodejs\\node.exe";
    const fakeCli = path.win32.join(
      "C:\\Program Files\\nodejs",
      "node_modules",
      "npm",
      "bin",
      "npm-cli.js",
    );
    const fakeNpxCli = path.win32.join(
      "C:\\Program Files\\nodejs",
      "node_modules",
      "npm",
      "bin",
      "npx-cli.js",
    );

    it("win32：裸名 npm → node + npm-cli.js（不返回 npm.cmd）", () => {
      const exists = (p: string) => p === fakeCli;
      const out = resolvePreviewNpmLauncher({
        executable: "npm",
        args: ["run", "dev"],
        platform: "win32",
        execPath: fakeExec,
        envPath: "",
        existsSync: exists,
      });
      expect(out.resolved).toBe(true);
      expect(out.executable).toBe(fakeExec);
      expect(out.args).toEqual([fakeCli, "run", "dev"]);
      expect(out.cliJs).toBe(fakeCli);
      expect(out.executable.toLowerCase().endsWith(".cmd")).toBe(false);
      expect(out.args.some((a) => a.toLowerCase().endsWith("npm.cmd"))).toBe(
        false,
      );
    });

    it("win32：裸名 npx → node + npx-cli.js", () => {
      const exists = (p: string) => p === fakeNpxCli;
      const out = resolvePreviewNpmLauncher({
        executable: "npx",
        args: ["serve", "."],
        platform: "win32",
        execPath: fakeExec,
        envPath: "",
        existsSync: exists,
      });
      expect(out.resolved).toBe(true);
      expect(out.executable).toBe(fakeExec);
      expect(out.args[0]).toBe(fakeNpxCli);
      expect(out.args.slice(1)).toEqual(["serve", "."]);
    });

    it("win32：也可从 PATH 目录旁的 node_modules/npm/bin 解析", () => {
      const pathDir = "D:\\tools\\nodejs";
      const viaPath = path.win32.join(
        pathDir,
        "node_modules",
        "npm",
        "bin",
        "npm-cli.js",
      );
      const out = resolvePreviewNpmLauncher({
        executable: "npm",
        args: ["run", "start"],
        platform: "win32",
        execPath: "C:\\other\\node.exe",
        envPath: pathDir,
        pathSep: ";",
        existsSync: (p) => p === viaPath,
      });
      expect(out.resolved).toBe(true);
      expect(out.cliJs).toBe(viaPath);
      expect(out.args[0]).toBe(viaPath);
    });

    it("POSIX：裸名 npm/npx 不改写（回归）", () => {
      for (const exe of ["npm", "npx"] as const) {
        const out = resolvePreviewNpmLauncher({
          executable: exe,
          args: ["run", "dev"],
          platform: "linux",
          execPath: "/usr/bin/node",
          existsSync: () => true,
        });
        expect(out.resolved).toBe(false);
        expect(out.executable).toBe(exe);
        expect(out.args).toEqual(["run", "dev"]);
      }
    });

    it("非 npm/npx 可执行名不改写（含 npm.cmd 也不在此 naive 放行）", () => {
      const outBare = resolvePreviewNpmLauncher({
        executable: "node",
        args: ["server.cjs"],
        platform: "win32",
        existsSync: () => true,
      });
      expect(outBare.resolved).toBe(false);
      expect(outBare.executable).toBe("node");

      // 若上游误传 npm.cmd：本解析器不认，避免变成「npm.cmd + shell:false」的 L163 路径。
      const outCmd = resolvePreviewNpmLauncher({
        executable: "npm.cmd",
        args: ["run", "dev"],
        platform: "win32",
        execPath: fakeExec,
        existsSync: () => true,
      });
      expect(outCmd.resolved).toBe(false);
      expect(outCmd.executable).toBe("npm.cmd");
    });

    it("win32：找不到 *-cli.js 时保持裸名（不发明新失败码）", () => {
      const out = resolvePreviewNpmLauncher({
        executable: "npm",
        args: ["run", "dev"],
        platform: "win32",
        execPath: fakeExec,
        envPath: "",
        existsSync: () => false,
      });
      expect(out.resolved).toBe(false);
      expect(out.executable).toBe("npm");
      expect(out.args).toEqual(["run", "dev"]);
    });
  });

  describe("findStaticPreviewRoot", () => {
    it("按 dist → build → public 取第一个存在的目录", () => {
      const dir = newRepo();
      fs.mkdirSync(path.join(dir, "build"));
      fs.mkdirSync(path.join(dir, "public"));
      expect(findStaticPreviewRoot(dir)).toBe(path.join(dir, "build"));
    });

    it("都没有返回 null", () => {
      const dir = newRepo();
      expect(findStaticPreviewRoot(dir)).toBeNull();
    });
  });

  describe("start / waitReady / stop", () => {
    it("启动后 waitReady 成功，GET 得到 200；端口落在 4200～4210", async () => {
      const dir = newRepo();
      const token = newProbeToken();
      writePkg(dir, { dev: "node server.cjs" }, listeningServerSource(token));
      const port = await allocatePreviewPort();
      expect(port).toBeGreaterThanOrEqual(4200);
      expect(port).toBeLessThanOrEqual(4210);

      const handle = await startAppPreview({
        worktreeDir: dir,
        port,
        command: nodeServerCommand(dir),
      });
      running.push(handle);

      const ready = await waitReady(port, {
        timeoutMs: 30_000,
        getStderr: () => handle.stderr(),
        expectedHeader: { name: PREVIEW_PROBE_HEADER, value: token },
      });
      expect(ready).toEqual({ ready: true });

      const body = await new Promise<string>((resolve, reject) => {
        http
          .get(handle.url, (res) => {
            expect(res.statusCode).toBe(200);
            const chunks: Buffer[] = [];
            res.on("data", (c) => chunks.push(c));
            res.on("end", () =>
              resolve(Buffer.concat(chunks).toString("utf8")),
            );
          })
          .on("error", reject);
      });
      expect(body).toBe("preview-ok");
      expect(handle.port).toBe(port);
      expect(handle.url).toBe(`http://127.0.0.1:${port}/`);
    }, 40_000);

    it("不监听端口时 timeoutMs:3000 失败且含 stderr 尾部", async () => {
      const dir = newRepo();
      const token = newProbeToken();
      writePkg(dir, { start: "node server.cjs" }, HANGING_SERVER);
      const port = await allocatePreviewPort();

      const handle = await startAppPreview({
        worktreeDir: dir,
        port,
        command: nodeServerCommand(dir),
      });
      running.push(handle);

      const ready = await waitReady(port, {
        intervalMs: 200,
        timeoutMs: 3_000,
        getStderr: () => handle.stderr(),
        expectedHeader: { name: PREVIEW_PROBE_HEADER, value: token },
      });
      expect(ready.ready).toBe(false);
      if (ready.ready) throw new Error("unreachable");
      expect(ready.stderrTail).toContain("fixture-stderr-tail");
    }, 20_000);

    it("不监听时外来 HTTP 监听不得判为 ready", async () => {
      const dir = newRepo();
      const token = newProbeToken();
      writePkg(dir, { start: "node server.cjs" }, HANGING_SERVER);
      const port = await allocatePreviewPort();

      const foreign = http.createServer((_req, res) => {
        res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
        res.end("foreign-ok");
      });
      await new Promise<void>((resolve, reject) => {
        foreign.once("error", reject);
        foreign.listen(port, "127.0.0.1", () => resolve());
      });

      try {
        const handle = await startAppPreview({
          worktreeDir: dir,
          port,
          command: nodeServerCommand(dir),
        });
        running.push(handle);

        const ready = await waitReady(port, {
          intervalMs: 200,
          timeoutMs: 3_000,
          getStderr: () => handle.stderr(),
          expectedHeader: { name: PREVIEW_PROBE_HEADER, value: token },
        });
        expect(ready.ready).toBe(false);
        if (ready.ready) throw new Error("unreachable");
        expect(ready.stderrTail).toContain("fixture-stderr-tail");
      } finally {
        await new Promise<void>((resolve, reject) => {
          foreign.close((err) => (err ? reject(err) : resolve()));
        });
      }
    }, 20_000);

    it("stopAppPreview 后端口可再次绑定", async () => {
      const dir = newRepo();
      const token = newProbeToken();
      writePkg(
        dir,
        { preview: "node server.cjs" },
        listeningServerSource(token),
      );
      const port = await allocatePreviewPort();

      const handle = await startAppPreview({
        worktreeDir: dir,
        port,
        command: nodeServerCommand(dir),
      });
      const ready = await waitReady(port, {
        timeoutMs: 30_000,
        getStderr: () => handle.stderr(),
        expectedHeader: { name: PREVIEW_PROBE_HEADER, value: token },
      });
      expect(ready.ready).toBe(true);

      await stopAppPreview(handle);
      // 已从 running 摘掉，避免 afterEach 二次 stop
      const idx = running.indexOf(handle);
      if (idx >= 0) running.splice(idx, 1);

      // 给内核一点时间释放
      const deadline = Date.now() + 5_000;
      let free = false;
      while (Date.now() < deadline) {
        free = await canBindPort(port);
        if (free) break;
        await new Promise((r) => setTimeout(r, 100));
      }
      expect(free).toBe(true);

      // 真正再 listen 一次确认
      await new Promise<void>((resolve, reject) => {
        const server = net.createServer();
        server.once("error", reject);
        server.listen(port, "127.0.0.1", () => {
          server.close(() => resolve());
        });
      });
    }, 40_000);

    it("无脚本时 startAppPreview 抛出白话错误", async () => {
      const dir = newRepo();
      writePkg(dir, { test: "echo x" });
      await expect(
        startAppPreview({ worktreeDir: dir, port: 4200 }),
      ).rejects.toThrow(NO_PREVIEW_PLAIN_MESSAGE);
    });
  });
});
