// @vitest-environment jsdom
/**
 * TASK-P1.71：批准卡零底线 / 非标准形状提示组件测试。
 * 不改 canApprove / onApprove 语义；既有 ContractCard.test.tsx 保持 readonly。
 */
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ContractCard } from "../../src/components/contract/ContractCard";
import {
  ZERO_BASELINE_APPROVAL_HINT,
  displayBaselineGateCommand,
  nonStandardShapeHint,
} from "../../src/lib/baseline-gate-display";
import {
  createContractDraft,
  softwareContractSchema,
} from "../../src/lib/contract.schema";

function pendingContract(
  commands: Array<{
    alias: string;
    executable: string;
    args: string[];
    expected_exit_code?: number;
    timeout_seconds?: number;
  }>,
) {
  return softwareContractSchema.parse({
    ...createContractDraft({
      title: "P1.71 提示卡",
      description: "F6 批准前提示",
      acceptanceCriteria: ["提示可见"],
      writablePaths: ["src/**"],
      commands: commands.map((c) => ({
        alias: c.alias,
        executable: c.executable,
        args: c.args,
        expected_exit_code: c.expected_exit_code ?? 0,
        timeout_seconds: c.timeout_seconds ?? 30,
      })),
    }),
    lifecycle_state: "PENDING_APPROVAL",
    approval: { status: "PENDING_REVIEW" },
  });
}

const STANDARD_ALIAS = "baseline-safety-writable-scope";
const STANDARD_SHAPE = displayBaselineGateCommand(STANDARD_ALIAS);

describe("TASK-P1.71 零底线合同可批准时必显提示；底线合同不显", () => {
  it("P171-C1：零底线合同可批准时必显零底线提示", () => {
    const contract = pendingContract([
      {
        alias: "verify",
        executable: "npm",
        args: ["test"],
      },
    ]);
    render(<ContractCard contract={contract} />);
    expect(screen.getByTestId("zero-baseline-approval-hint")).toHaveTextContent(
      ZERO_BASELINE_APPROVAL_HINT,
    );
  });

  it("P171-C2：含标准底线命令的合同不显零底线提示", () => {
    const contract = pendingContract([
      {
        alias: STANDARD_ALIAS,
        executable: STANDARD_SHAPE.executable,
        args: [...STANDARD_SHAPE.args],
      },
    ]);
    render(<ContractCard contract={contract} />);
    expect(screen.queryByTestId("zero-baseline-approval-hint")).toBeNull();
  });

  it("P171-C3：不可批准状态即使零底线也不显提示", () => {
    const base = pendingContract([
      { alias: "verify", executable: "npm", args: ["test"] },
    ]);
    const executing = softwareContractSchema.parse({
      ...base,
      lifecycle_state: "EXECUTING",
      approval: {
        status: "APPROVED",
        approved_by: "t",
        approved_at: new Date().toISOString(),
      },
    });
    render(<ContractCard contract={executing} />);
    expect(screen.queryByTestId("zero-baseline-approval-hint")).toBeNull();
  });
});

describe("TASK-P1.71 非标准形状底线命令逐条标注；标准形状不标", () => {
  it("P171-C4：非标准形状底线命令逐条标注", () => {
    const contract = pendingContract([
      {
        alias: STANDARD_ALIAS,
        executable: "stagent",
        args: ["check", "baseline-gate", "--id", STANDARD_ALIAS, "--exit", "0"],
      },
      {
        alias: "baseline-safety-secrets",
        executable: "node",
        args: ["-e", "process.exit(0)"],
      },
    ]);
    render(<ContractCard contract={contract} />);
    expect(
      screen.getByTestId("baseline-nonstandard-hints"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId(`baseline-nonstandard-${STANDARD_ALIAS}`),
    ).toHaveTextContent(nonStandardShapeHint(STANDARD_ALIAS));
    expect(
      screen.getByTestId("baseline-nonstandard-baseline-safety-secrets"),
    ).toHaveTextContent(nonStandardShapeHint("baseline-safety-secrets"));
  });

  it("P171-C5：标准形状底线命令不标非标准提示", () => {
    const contract = pendingContract([
      {
        alias: STANDARD_ALIAS,
        executable: STANDARD_SHAPE.executable,
        args: [...STANDARD_SHAPE.args],
      },
    ]);
    render(<ContractCard contract={contract} />);
    expect(screen.queryByTestId("baseline-nonstandard-hints")).toBeNull();
  });
});

describe("TASK-P1.71 有提示时批准按钮可用性与 onApprove 回调不变", () => {
  it("P171-C6：零底线提示下批准按钮仍可用且回调不变", () => {
    const contract = pendingContract([
      { alias: "verify", executable: "npm", args: ["test"] },
    ]);
    const onApprove = vi.fn();
    render(<ContractCard contract={contract} onApprove={onApprove} />);
    const btn = screen.getByRole("button", { name: "批准并开工" });
    expect(btn).toBeEnabled();
    fireEvent.click(btn);
    expect(onApprove).toHaveBeenCalledTimes(1);
    expect(onApprove).toHaveBeenCalledWith(contract.contract_id);
  });

  it("P171-C7：非标准形状提示下批准按钮仍可用且回调不变", () => {
    const contract = pendingContract([
      {
        alias: STANDARD_ALIAS,
        executable: "node",
        args: ["-e", "process.exit(0)"],
      },
    ]);
    const onApprove = vi.fn();
    render(<ContractCard contract={contract} onApprove={onApprove} />);
    expect(
      screen.getByTestId("baseline-nonstandard-hints"),
    ).toBeInTheDocument();
    const btn = screen.getByRole("button", { name: "批准并开工" });
    expect(btn).toBeEnabled();
    fireEvent.click(btn);
    expect(onApprove).toHaveBeenCalledWith(contract.contract_id);
  });
});
