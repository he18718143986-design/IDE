/**
 * TASK-P1.34：控制台消费权威 archive_ok，缺失 / 失败不误报已交付（DoD P134-P3）。
 * Q2 默认：真机试玩挂载判据按 lifecycle MERGED，保持现网行为。
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { projectContractState } from "../../src/lib/state/contract-state-projection";
import { listContractsWithArchive } from "../../src/lib/daemon-api";
import {
  consoleDeliverySource,
  consoleMergedPreviewMount,
  resolveConsoleArchiveOk,
} from "../../src/routes/index";

const ARCHIVED = "已交付归档";

function deliveryOf(lifecycle: string, archiveOk?: boolean) {
  return projectContractState(
    consoleDeliverySource({ lifecycle_state: lifecycle }, archiveOk),
  );
}

describe("TASK-P1.34 控制台 archive_ok 权威消费", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("MERGED + 权威 true → 已交付归档、delivery_complete=true", () => {
    const p = deliveryOf("MERGED", true);
    expect(p.delivery.delivery_complete).toBe(true);
    expect(p.ui_copy.deliveryNote).toContain(ARCHIVED);
  });

  it("MERGED + 权威 false（归档失败）→ 不误报已交付", () => {
    const p = deliveryOf("MERGED", false);
    expect(p.delivery.delivery_complete).toBe(false);
    expect(p.ui_copy.deliveryNote).not.toContain(ARCHIVED);
  });

  it("MERGED + 字段缺失 → 不再缺省按已归档（delivery_complete=false）", () => {
    const p = deliveryOf("MERGED");
    expect(p.delivery.delivery_complete).toBe(false);
    expect(p.ui_copy.deliveryNote).not.toContain(ARCHIVED);
  });

  it("合同对象上的非权威 archive_ok 不被采信", () => {
    const src = consoleDeliverySource({
      lifecycle_state: "MERGED",
      archive_ok: true,
    } as { lifecycle_state: string });
    expect(src.archive_ok).toBeUndefined();
  });

  it("resolveConsoleArchiveOk：推送 / 快照优先，其次列表映射，均无则无法确认", () => {
    expect(
      resolveConsoleArchiveOk(
        "c1",
        { c1: { archive_ok: false } },
        { c1: true },
      ),
    ).toBe(false);
    expect(resolveConsoleArchiveOk("c1", { c1: {} }, { c1: true })).toBe(true);
    expect(resolveConsoleArchiveOk("c1", {}, {})).toBeUndefined();
    expect(resolveConsoleArchiveOk(null, {}, { c1: true })).toBeUndefined();
  });

  it("Q2 默认：挂载判据只看 lifecycle MERGED，与归档结论解耦", () => {
    expect(consoleMergedPreviewMount({ lifecycle_state: "MERGED" })).toBe(true);
    expect(consoleMergedPreviewMount({ lifecycle_state: "AUDITED" })).toBe(
      false,
    );
    expect(consoleMergedPreviewMount({ lifecycle_state: "DELIVERED" })).toBe(
      false,
    );
    expect(consoleMergedPreviewMount(null)).toBe(false);
  });

  it("listContractsWithArchive：只采信布尔值；旧 Daemon 无映射时为空映射", async () => {
    const bodies = [
      {
        contracts: [],
        archive_ok_by_contract: { a: true, b: false, c: "yes", d: null },
      },
      { contracts: [] },
    ];
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      text: async () => JSON.stringify(bodies.shift()),
    }));
    vi.stubGlobal("fetch", fetchMock);
    const conn = { baseUrl: "http://127.0.0.1:3001", token: "t" };
    expect(
      (await listContractsWithArchive(conn)).archive_ok_by_contract,
    ).toEqual({ a: true, b: false });
    expect(
      (await listContractsWithArchive(conn)).archive_ok_by_contract,
    ).toEqual({});
  });

  it("源码接线：删除 MERGED 缺省 true；挂载走 Q2 判据；deliveryNote 走权威值", () => {
    const src = fs.readFileSync(
      path.resolve(__dirname, "../../src/routes/index.tsx"),
      "utf8",
    );
    expect(src).not.toMatch(/=== "MERGED" \? true : undefined/);
    expect(src.match(/consoleMergedPreviewMount\(/g)?.length).toBe(3);
    expect(src).toMatch(
      /consoleDeliverySource\(\s*selected,\s*resolveConsoleArchiveOk\(/,
    );
    expect(src).toContain("listContractsWithArchive(conn)");
  });
});
