// @vitest-environment jsdom
/**
 * TASK-P1.35：控制台「重新归档」入口（Q3 默认 A，用户触发）。
 * - 入口只在 MERGED 且权威 archive_ok === false 时出现；true / 缺失 / 非 MERGED 不出现；
 * - 点击只发 POST /api/contracts/:id/compensate-archive，不本地乐观改写交付态；
 * - 已批准偏离：入口放方案工作台顶部（中栏 middleBanner，交付说明正下方），不放任务图交付说明处。
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import {
  ArchiveCompensationBanner,
  consoleArchiveCompensationVisible,
} from "../../src/routes/index";
import { compensateContractArchive } from "../../src/lib/daemon-api";

const INDEX_SRC = fs.readFileSync(
  path.resolve(__dirname, "../../src/routes/index.tsx"),
  "utf8",
);

describe("TASK-P1.35 控制台重新归档入口", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("显示判据：仅 MERGED + archive_ok === false", () => {
    expect(
      consoleArchiveCompensationVisible({ lifecycle_state: "MERGED" }, false),
    ).toBe(true);
    expect(
      consoleArchiveCompensationVisible({ lifecycle_state: "MERGED" }, true),
    ).toBe(false);
    expect(
      consoleArchiveCompensationVisible(
        { lifecycle_state: "MERGED" },
        undefined,
      ),
    ).toBe(false);
    expect(
      consoleArchiveCompensationVisible({ lifecycle_state: "AUDITED" }, false),
    ).toBe(false);
    expect(consoleArchiveCompensationVisible(null, false)).toBe(false);
  });

  it("横幅展示交付说明并在其下方给出「重新归档」按钮，点击回调被调用", () => {
    const onCompensate = vi.fn();
    render(
      <ArchiveCompensationBanner
        deliveryNote="已合入（归档未完成，尚未标交付完成）"
        busy={false}
        error={null}
        onCompensate={onCompensate}
      />,
    );
    const note = screen.getByTestId("archive-compensation-delivery-note");
    const btn = screen.getByTestId("archive-compensation-retry");
    expect(note.textContent).toContain("归档未完成");
    expect(
      note.compareDocumentPosition(btn) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    fireEvent.click(btn);
    expect(onCompensate).toHaveBeenCalledTimes(1);
  });

  it("进行中禁用按钮；失败只显示错误，不改交付说明", () => {
    render(
      <ArchiveCompensationBanner
        deliveryNote="已合入（归档未完成，尚未标交付完成）"
        busy
        error="重新归档没有成功，交付状态保持不变，可以稍后再试。"
        onCompensate={() => {}}
      />,
    );
    const btn = screen.getByTestId(
      "archive-compensation-retry",
    ) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(
      screen.getByTestId("archive-compensation-error").textContent,
    ).toContain("保持不变");
    expect(
      screen.getByTestId("archive-compensation-delivery-note").textContent,
    ).not.toContain("已交付归档");
  });

  it("API：POST /api/contracts/:id/compensate-archive；409 抛错不吞", async () => {
    const calls: Array<{ url: string; method?: string }> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ url, method: init?.method });
        return new Response(
          JSON.stringify({
            error: "archive_compensation_not_applicable",
            code: "E_ARCHIVE_ALREADY_CONFIRMED",
            message: "这份合同的归档已经完成，不需要重新归档。",
          }),
          { status: 409, headers: { "content-type": "application/json" } },
        );
      }),
    );
    await expect(
      compensateContractArchive(
        { baseUrl: "http://127.0.0.1:3001", token: "t" },
        "c/1",
      ),
    ).rejects.toMatchObject({ status: 409 });
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]!.url).toContain("/api/contracts/c%2F1/compensate-archive");
    expect(calls[0]!.method).toBe("POST");
  });

  it("接线：入口挂在 middleBanner 顶部、不挂任务图；点击处理不写 presentationByContract", () => {
    const mb = INDEX_SRC.indexOf("middleBanner={");
    expect(mb).toBeGreaterThan(-1);
    const bannerAt = INDEX_SRC.indexOf("<ArchiveCompensationBanner", mb);
    const compilerAt = INDEX_SRC.indexOf("<CompilerStatusBanner", mb);
    expect(bannerAt).toBeGreaterThan(mb);
    expect(bannerAt).toBeLessThan(compilerAt);
    // 任务图仍只拿交付说明，不挂入口
    const taskGraph = INDEX_SRC.slice(INDEX_SRC.indexOf("<TaskGraphPane"));
    expect(taskGraph.slice(0, taskGraph.indexOf("/>"))).not.toContain(
      "ArchiveCompensation",
    );
    const handlerStart = INDEX_SRC.indexOf("const handleArchiveCompensation");
    const handler = INDEX_SRC.slice(
      handlerStart,
      INDEX_SRC.indexOf("}, [conn, selected]);", handlerStart),
    );
    expect(handler).toContain("compensateContractArchive(conn, contractId)");
    expect(handler).not.toContain("setPresentationByContract");
    expect(handler).not.toContain("setContracts");
  });
});
