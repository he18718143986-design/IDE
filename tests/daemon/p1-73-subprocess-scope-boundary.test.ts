/**
 * TASK-P1.73 DoD-(d)：子进程边界哨兵——普通子进程文件写入是否越 Scope。
 * 只证事实：能越界则记「架构缺口待拍板」，不擅自改隔离模型。
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { describe, it, expect } from "vitest";

describe("TASK-P1.73 subprocess Scope boundary (sentinel)", () => {
  it("P173-D1：普通子进程可写哨兵目录外路径（架构缺口待拍板，不定方向）", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "p173-bound-"));
    const scopeDir = path.join(root, "scope");
    const outsideDir = path.join(root, "outside");
    fs.mkdirSync(scopeDir, { recursive: true });
    fs.mkdirSync(outsideDir, { recursive: true });
    const outsideFile = path.join(outsideDir, "sentinel.txt");

    // 模拟「在 Scope 内 cwd 启动的普通子进程」写 Scope 外路径——OS 级无强制容器时通常成功
    const script = `
      const fs = require('fs');
      fs.writeFileSync(${JSON.stringify(outsideFile)}, 'p173-sentinel');
      process.exit(0);
    `;
    const r = spawnSync(process.execPath, ["-e", script], {
      cwd: scopeDir,
      encoding: "utf8",
    });
    expect(r.status).toBe(0);

    const escaped = fs.existsSync(outsideFile);
    // 如实记录：若能写入 Scope 外，则普通子进程未受 OS 级 Scope 强制隔离
    expect(escaped).toBe(true);
    // 架构结论写入期望文案（测试断言存在性；报告标「架构缺口待拍板」）
    const finding = escaped
      ? "ARCHITECTURE_GAP_PENDING_DECISION: plain subprocess can write outside Scope (no OS-level fence)"
      : "BOUND_OK: plain subprocess could not write outside Scope";
    expect(finding.startsWith("ARCHITECTURE_GAP")).toBe(true);

    // cleanup
    try {
      fs.rmSync(root, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  });
});
