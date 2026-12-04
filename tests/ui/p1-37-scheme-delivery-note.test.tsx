// @vitest-environment jsdom
/**
 * TASK-P1.37：任务图页签日常不可达（C.10c / C.18 设计如此），交付说明迁到方案工作台中栏。
 * - MERGED + archive_ok === true：显示「已交付归档」SDK 原文；
 * - MERGED + archive_ok 缺失：显示「已合入项目」SDK 原文；
 * - MERGED + archive_ok === false：交给 P1.35 补偿横幅，新展示返回 null（Q3 互斥，不重复）；
 * - 非 MERGED / 无合同：不显示；
 * - 接线：挂在 middleBanner 内补偿横幅之后、CompilerStatusBanner 之前；TaskGraphPane 传参不动（Q4）。
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import {
  SchemeDeliveryNoteBanner,
  consoleArchiveCompensationVisible,
  consoleDeliverySource,
  consoleSchemeDeliveryNote,
} from "../../src/routes/index";
import { projectContractState } from "../../src/lib/state/contract-state-projection";

const INDEX_SRC = fs.readFileSync(
  path.resolve(__dirname, "../../src/routes/index.tsx"),
  "utf8",
);

const MERGED = { lifecycle_state: "MERGED" } as const;

function sdkNote(archiveOk: boolean | undefined): string | null {
  return projectContractState(consoleDeliverySource(MERGED, archiveOk)).ui_copy
    .deliveryNote;
}

describe("TASK-P1.37 方案工作台交付说明", () => {
  afterEach(() => cleanup());

  it("archive_ok === true：显示已交付归档文案（SDK 原文）", () => {
    const note = consoleSchemeDeliveryNote(MERGED, true);
    expect(note).toBe(sdkNote(true));
    expect(note).toContain("已交付归档");
  });

  it("archive_ok 缺失：显示已合入项目文案（SDK 原文，不误报已交付）", () => {
    const note = consoleSchemeDeliveryNote(MERGED, undefined);
    expect(note).toBe(sdkNote(undefined));
    expect(note).toContain("已合入项目");
    expect(note).not.toContain("已交付归档");
  });

  it("archive_ok === false：由补偿横幅展示，新展示不出现（互斥不重复）", () => {
    expect(consoleArchiveCompensationVisible(MERGED, false)).toBe(true);
    expect(consoleSchemeDeliveryNote(MERGED, false)).toBeNull();
  });

  it("非 MERGED / 无合同：不显示", () => {
    for (const state of ["AUDITED", "PROPOSED", "ABORTED", "", undefined]) {
      expect(
        consoleSchemeDeliveryNote({ lifecycle_state: state }, true),
      ).toBeNull();
      expect(
        consoleSchemeDeliveryNote({ lifecycle_state: state }, undefined),
      ).toBeNull();
    }
    expect(consoleSchemeDeliveryNote(null, true)).toBeNull();
    expect(consoleSchemeDeliveryNote(undefined, undefined)).toBeNull();
  });

  it("三种状态下用户在方案工作台均能看到交付说明（true / 缺失走新展示，false 走补偿横幅）", () => {
    for (const ok of [true, undefined, false] as const) {
      const viaScheme = consoleSchemeDeliveryNote(MERGED, ok);
      const viaCompensation = consoleArchiveCompensationVisible(MERGED, ok)
        ? sdkNote(ok)
        : null;
      expect(Boolean(viaScheme) !== Boolean(viaCompensation)).toBe(true);
    }
  });

  it("渲染：只读状态条原样展示文案，无按钮", () => {
    const note = sdkNote(true)!;
    render(<SchemeDeliveryNoteBanner note={note} />);
    const el = screen.getByTestId("scheme-delivery-note");
    expect(el.textContent).toBe(note);
    expect(el.getAttribute("role")).toBe("status");
    expect(el.querySelector("button")).toBeNull();
  });

  it("接线：middleBanner 内补偿横幅 → 交付说明 → CompilerStatusBanner；TaskGraphPane 传参不动", () => {
    const mb = INDEX_SRC.indexOf("middleBanner={");
    expect(mb).toBeGreaterThan(-1);
    const compensationAt = INDEX_SRC.indexOf("<ArchiveCompensationBanner", mb);
    const schemeAt = INDEX_SRC.indexOf("<SchemeDeliveryNoteBanner", mb);
    const compilerAt = INDEX_SRC.indexOf("<CompilerStatusBanner", mb);
    expect(compensationAt).toBeGreaterThan(mb);
    expect(schemeAt).toBeGreaterThan(compensationAt);
    expect(schemeAt).toBeLessThan(compilerAt);
    const wiring = INDEX_SRC.slice(compensationAt, compilerAt);
    expect(wiring).toContain(
      "consoleSchemeDeliveryNote(\n                  selected,\n                  resolveConsoleArchiveOk(selectedId, presentationByContract),",
    );
    // Q4：任务图仍按 P1.34 拿交付说明，未改为新判据
    const taskGraph = INDEX_SRC.slice(INDEX_SRC.indexOf("<TaskGraphPane"));
    const props = taskGraph.slice(0, taskGraph.indexOf("/>"));
    expect(props).toContain("deliveryNote={");
    expect(props).not.toContain("consoleSchemeDeliveryNote");
  });

  it("文案来源：helper 只取 SDK ui_copy.deliveryNote，不在控制台拼写文案", () => {
    const start = INDEX_SRC.indexOf(
      "export function consoleSchemeDeliveryNote",
    );
    const body = INDEX_SRC.slice(start, INDEX_SRC.indexOf("\n}\n", start));
    expect(body).toContain(
      "projectContractState(consoleDeliverySource(contract, archiveOk))",
    );
    expect(body).toContain(".deliveryNote");
    expect(body).not.toMatch(/"本合同/);
  });
});
