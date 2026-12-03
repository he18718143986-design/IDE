/**
 * TASK-P1.33（P133-P3 / P133-P4）：编译状态横幅的超时文案与重试按钮；
 * 以及前端 daemon-api 的状态读取 / 重试请求形状。
 */
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { CompilerStatusBanner } from "../../src/components/scheme/CompilerStatusBanner";
import {
  COMPILER_RETRY_BUTTON_TEXT,
  FAILURE_BANNER_TEXT,
  RETRYABLE_FAILURE_BANNER_TEXT,
  TIMEOUT_RETRY_BANNER_TEXT,
} from "../../src/lib/journey/compiler-banners";
import {
  fetchIntentCompilerStatus,
  retryIntentCompile,
  type DaemonConnection,
} from "../../src/lib/daemon-api";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("P133-P3 编译状态横幅：超时文案与重试按钮", () => {
  it("超时文案独立且含重试指引；与满 3 次文案不同", () => {
    expect(TIMEOUT_RETRY_BANNER_TEXT).toContain("超时");
    expect(TIMEOUT_RETRY_BANNER_TEXT).toContain(COMPILER_RETRY_BUTTON_TEXT);
    expect(RETRYABLE_FAILURE_BANNER_TEXT).toContain(COMPILER_RETRY_BUTTON_TEXT);
    expect(TIMEOUT_RETRY_BANNER_TEXT).not.toBe(FAILURE_BANNER_TEXT);
    expect(FAILURE_BANNER_TEXT).toContain("连续整理失败");
  });

  it("超时态显示文案与重试按钮；点击调用 onRetry", () => {
    const onRetry = vi.fn();
    render(
      <CompilerStatusBanner
        text={TIMEOUT_RETRY_BANNER_TEXT}
        onRetry={onRetry}
      />,
    );
    expect(screen.getByTestId("compiler-status-banner-text").textContent).toBe(
      TIMEOUT_RETRY_BANNER_TEXT,
    );
    const btn = screen.getByTestId("compiler-status-banner-retry");
    expect(btn.textContent).toBe(COMPILER_RETRY_BUTTON_TEXT);
    fireEvent.click(btn);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("重试在途时按钮禁用；未传 onRetry 时不出现按钮", () => {
    const { rerender } = render(
      <CompilerStatusBanner
        text={TIMEOUT_RETRY_BANNER_TEXT}
        onRetry={() => undefined}
        retrying
      />,
    );
    expect(
      (screen.getByTestId("compiler-status-banner-retry") as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    rerender(<CompilerStatusBanner text={FAILURE_BANNER_TEXT} />);
    expect(screen.queryByTestId("compiler-status-banner-retry")).toBeNull();
    expect(screen.getByTestId("compiler-status-banner").textContent).toBe(
      FAILURE_BANNER_TEXT,
    );
  });

  it("成功后横幅消失（text=null 不渲染）", () => {
    function Harness() {
      const [text, setText] = useState<string | null>(
        TIMEOUT_RETRY_BANNER_TEXT,
      );
      return <CompilerStatusBanner text={text} onRetry={() => setText(null)} />;
    }
    render(<Harness />);
    fireEvent.click(screen.getByTestId("compiler-status-banner-retry"));
    expect(screen.queryByTestId("compiler-status-banner")).toBeNull();
  });
});

describe("P133-P3 daemon-api：状态读取与重试请求", () => {
  const conn: DaemonConnection = {
    baseUrl: "http://127.0.0.1:3999",
    token: "tok",
  } as DaemonConnection;

  it("GET /api/supervisor/intent/status 与 POST /api/supervisor/intent/retry", async () => {
    const seen: Array<{ url: string; method: string }> = [];
    vi.stubGlobal("fetch", (async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      const url = typeof input === "string" ? input : input.toString();
      seen.push({ url, method: init?.method ?? "GET" });
      const body = url.endsWith("/status")
        ? {
            host_ready: true,
            status: "rejected",
            failure_count: 1,
            last_failure: {
              stage: "model",
              detail: "timeout",
              timeout: true,
              at: "2026-12-03T00:00:00.000Z",
            },
            pending_turns: 1,
            in_flight: false,
            retry_available: true,
            banner: TIMEOUT_RETRY_BANNER_TEXT,
          }
        : { accepted: true, reason: "accepted" };
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }) as typeof fetch);

    const status = await fetchIntentCompilerStatus(conn);
    expect(status.retry_available).toBe(true);
    expect(status.last_failure?.timeout).toBe(true);
    const retry = await retryIntentCompile(conn);
    expect(retry).toMatchObject({ accepted: true, reason: "accepted" });
    expect(seen.map((s) => [new URL(s.url).pathname, s.method])).toEqual([
      ["/api/supervisor/intent/status", "GET"],
      ["/api/supervisor/intent/retry", "POST"],
    ]);
  });
});
