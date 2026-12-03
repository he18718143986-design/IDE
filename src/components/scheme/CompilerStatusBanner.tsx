/**
 * 意图编译器状态横幅（TASK-J.10 / V-06；TASK-P1.33 可选重试按钮）。
 * 纯展示：不触发模型、不回流右栏。重试只在调用方传入 onRetry 时出现。
 */
import type { ReactElement } from "react";
import {
  COMPILER_RETRY_BUTTON_TEXT,
  OFFLINE_BANNER_TEXT,
} from "../../lib/journey/compiler-banners";

export interface CompilerStatusBannerProps {
  text: string | null;
  /** 测试与无障碍：data-testid */
  testId?: string;
  /** TASK-P1.33：传入时显示重试按钮 */
  onRetry?: () => void;
  /** TASK-P1.33：重试请求在途时禁用按钮 */
  retrying?: boolean;
}

export function CompilerStatusBanner(
  props: CompilerStatusBannerProps,
): ReactElement | null {
  if (!props.text) return null;
  const testId = props.testId ?? "compiler-status-banner";
  if (!props.onRetry) {
    return (
      <div
        role="status"
        data-testid={testId}
        className="stagent-compiler-banner"
      >
        {props.text}
      </div>
    );
  }
  const onRetry = props.onRetry;
  return (
    <div
      role="status"
      data-testid={testId}
      className="stagent-compiler-banner flex items-center justify-between gap-2"
    >
      <span data-testid={`${testId}-text`}>{props.text}</span>
      <button
        type="button"
        data-testid={`${testId}-retry`}
        className="shrink-0 rounded border border-border px-2 py-0.5 text-xs hover:bg-muted disabled:opacity-50"
        disabled={props.retrying === true}
        onClick={() => {
          onRetry();
        }}
      >
        {COMPILER_RETRY_BUTTON_TEXT}
      </button>
    </div>
  );
}

export { OFFLINE_BANNER_TEXT };
