#!/usr/bin/env node
/**
 * Lightweight entrypoint for `stagent check baseline-gate`.
 *
 * The normal CLI eagerly imports the Daemon, Supervisor and workspace stacks.
 * Baseline self-check commands need only the baseline-gates module, so route
 * them here to avoid paying for the unrelated application dependency graph
 * once per gate subprocess.
 */
import process from "node:process";

function flag(args: readonly string[], name: string): string | undefined {
  const index = args.indexOf(name);
  if (index < 0) return undefined;
  const value = args[index + 1];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function emit(exitCode: number, value: Record<string, unknown>): void {
  process.stdout.write(`${JSON.stringify(value)}\n`);
  process.exitCode = exitCode;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args[0] !== "check" || args[1] !== "baseline-gate") {
    emit(1, { ok: false, error: "expected check baseline-gate" });
    return;
  }

  const id = flag(args, "--id");
  if (!id) {
    emit(1, { ok: false, error: "missing or unknown --id for baseline-gate" });
    return;
  }

  // Validate the alias before all optional flags, matching the full CLI's
  // fail-closed ordering (notably, --exit cannot bless an unknown alias).
  const importStarted = performance.now();
  const { isBaselineGateAlias, runBaselineGateBody } = await import(
    "../daemon/guard/baseline-gates"
  );
  const importMs = performance.now() - importStarted;
  if (!isBaselineGateAlias(id)) {
    emit(1, {
      ok: false,
      error: "missing or unknown --id for baseline-gate",
    });
    return;
  }

  const sampleRaw = flag(args, "--sample");
  if (
    sampleRaw !== undefined &&
    sampleRaw !== "clean" &&
    sampleRaw !== "violating" &&
    sampleRaw !== "self-check"
  ) {
    emit(1, {
      ok: false,
      error: 'invalid --sample; use "clean", "violating", or "self-check"',
      id,
    });
    return;
  }

  const layerRaw = flag(args, "--layer");
  if (
    layerRaw !== undefined &&
    layerRaw !== "self-test" &&
    layerRaw !== "real"
  ) {
    emit(1, {
      ok: false,
      error: 'invalid --layer; use "self-test" or "real"',
      id,
    });
    return;
  }

  const exitRaw = flag(args, "--exit");
  if (exitRaw !== undefined) {
    const parsed = Number(exitRaw);
    if (!Number.isInteger(parsed) || parsed < 0) {
      emit(1, {
        ok: false,
        error: "invalid --exit; use a non-negative integer",
        id,
      });
      return;
    }
    emit(parsed, {
      ok: parsed === 0,
      stub: false,
      body: "forced",
      id,
      mode: "forced",
      semantic: "FORCED",
      validates_current_contract: false,
    });
    return;
  }

  const options: {
    sample?: "clean" | "violating" | "self-check";
    layer?: "self-test" | "real";
  } = {};
  if (sampleRaw !== undefined) options.sample = sampleRaw;
  if (layerRaw !== undefined) options.layer = layerRaw;

  const bodyStarted = performance.now();
  const body = runBaselineGateBody(
    id,
    Object.keys(options).length === 0 ? undefined : options,
  );
  const bodyMs = performance.now() - bodyStarted;
  if (process.env["STAGENT_P181D_TIMING"] === "1") {
    process.stderr.write(
      `[TASK-P1.81d timing] baseline-gate ${id} import=${importMs.toFixed(1)}ms body=${bodyMs.toFixed(1)}ms\n`,
    );
  }
  emit(body.exitCode, {
    ok: body.ok,
    stub: body.stub,
    body: body.body,
    id: body.id,
    mode: body.mode,
    semantic: body.semantic,
    verdict: body.verdict,
    validates_current_contract: body.validates_current_contract,
    ...(body.reason === undefined ? {} : { reason: body.reason }),
  });
}

void main().catch((error: unknown) => {
  emit(1, {
    ok: false,
    error: error instanceof Error ? error.message : String(error),
  });
});
