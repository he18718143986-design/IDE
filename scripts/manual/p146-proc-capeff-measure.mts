/**
 * TASK-P1.46 隔离实测脚本（只读产品代码；不启动现场 Daemon；不占用 3002–3012）。
 *
 * 口径：
 * - 直读 docker-container-host.ts：恒 --cap-drop ALL，默认 --cap-add DAC_OVERRIDE，
 *   --security-opt no-new-privileges；注释写明容器内 CapEff=0x2。
 * - 实测：SANDBOX_ENFORCED 等价入口 runInSandbox(DockerContainerHost, DENY + scoped)
 *   下读 /proc/self/status CapEff/CapBnd，与配置逐项比对；不预设数值（Q2），
 *   从 Linux CAP_* 编号解码 DAC_OVERRIDE=1 → bit mask 0x2。
 * - 不改 SANDBOX_ENFORCED/DENY 语义；能力泄漏如实记录、不擅自修证（Q3）。
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { DockerContainerHost } from "../../daemon/worker/cli-host/docker-container-host.ts";
import {
  resolveScopedMounts,
  runInSandbox,
  sandboxWitness,
} from "../../daemon/worker/sandbox/container-host.ts";

const EVID =
  process.env.P146_EVIDENCE_DIR ??
  path.join(os.tmpdir(), "p146-measure-evidence");
const IMAGE = process.env.P146_IMAGE ?? "alpine:3.20";
const TIP = process.env.P146_TIP ?? "unknown";

fs.mkdirSync(EVID, { recursive: true });

function writeJson(name: string, data: unknown) {
  const p = path.join(EVID, name);
  fs.writeFileSync(p, JSON.stringify(data, null, 2) + "\n", "utf8");
  return p;
}

function dockerOut(args: string[]): { status: number | null; stdout: string; stderr: string } {
  const r = spawnSync("docker", args, { encoding: "utf8" });
  return {
    status: r.status,
    stdout: r.stdout || "",
    stderr: r.stderr || "",
  };
}

/** Linux capability names by bit index (kernel uapi/linux/capability.h). */
const CAP_NAMES: Record<number, string> = {
  0: "CAP_CHOWN",
  1: "CAP_DAC_OVERRIDE",
  2: "CAP_DAC_READ_SEARCH",
  3: "CAP_FOWNER",
  4: "CAP_FSETID",
  5: "CAP_KILL",
  6: "CAP_SETGID",
  7: "CAP_SETUID",
  8: "CAP_SETPCAP",
  9: "CAP_LINUX_IMMUTABLE",
  10: "CAP_NET_BIND_SERVICE",
  11: "CAP_NET_BROADCAST",
  12: "CAP_NET_ADMIN",
  13: "CAP_NET_RAW",
  14: "CAP_IPC_LOCK",
  15: "CAP_IPC_OWNER",
  16: "CAP_SYS_MODULE",
  17: "CAP_SYS_RAWIO",
  18: "CAP_SYS_CHROOT",
  19: "CAP_SYS_PTRACE",
  20: "CAP_SYS_PACCT",
  21: "CAP_SYS_ADMIN",
  22: "CAP_SYS_BOOT",
  23: "CAP_SYS_NICE",
  24: "CAP_SYS_RESOURCE",
  25: "CAP_SYS_TIME",
  26: "CAP_SYS_TTY_CONFIG",
  27: "CAP_MKNOD",
  28: "CAP_LEASE",
  29: "CAP_AUDIT_WRITE",
  30: "CAP_AUDIT_CONTROL",
  31: "CAP_SETFCAP",
  32: "CAP_MAC_OVERRIDE",
  33: "CAP_MAC_ADMIN",
  34: "CAP_SYSLOG",
  35: "CAP_WAKE_ALARM",
  36: "CAP_BLOCK_SUSPEND",
  37: "CAP_AUDIT_READ",
  38: "CAP_PERFMON",
  39: "CAP_BPF",
  40: "CAP_CHECKPOINT_RESTORE",
};

function decodeCapHex(hex: string): { bits: number[]; names: string[]; raw: string } {
  const cleaned = hex.trim().toLowerCase().replace(/^0x/, "");
  const value = BigInt(`0x${cleaned || "0"}`);
  const bits: number[] = [];
  const names: string[] = [];
  for (let i = 0; i < 64; i++) {
    if ((value & (1n << BigInt(i))) !== 0n) {
      bits.push(i);
      names.push(CAP_NAMES[i] ?? `CAP_UNKNOWN_${i}`);
    }
  }
  return { bits, names, raw: cleaned.padStart(16, "0") };
}

function listSbxNames(): string[] {
  const r = dockerOut([
    "ps",
    "-a",
    "--filter",
    "label=stagent.sandbox=1",
    "--format",
    "{{.Names}}",
  ]);
  return r.stdout
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
}

async function measureCapEff() {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "p146-capeff-wt-"));
  fs.mkdirSync(path.join(work, "src"), { recursive: true });
  fs.mkdirSync(path.join(work, ".git"), { recursive: true });
  fs.writeFileSync(path.join(work, ".git", "HEAD"), "ref: refs/heads/main\n");
  fs.writeFileSync(path.join(work, "src", "probe.txt"), "p146\n");

  const host = new DockerContainerHost({
    image: IMAGE,
    namePrefix: "stagent-sbx-p146c",
    // Match product default (docker-container-host.ts L316: opts.capAdd ?? ["DAC_OVERRIDE"])
    capAdd: ["DAC_OVERRIDE"],
  });

  const spec = resolveScopedMounts(work, ["src"], {
    containerWorkRoot: "/work",
    mode: "scoped",
  });
  writeJson("resolve-scoped-mounts.json", {
    gitTmpfsSkippedDueToGitFile: spec.gitTmpfsSkippedDueToGitFile,
    dockerArgs: spec.dockerArgs,
    entries: spec.entries,
  });

  const name = `stagent-sbx-p146c-${Date.now().toString(36)}`;
  const args = host.buildArgs(
    {
      worktreeRoot: work,
      argv: ["sleep", "30"],
      networkPolicy: "DENY",
      mountMode: "scoped",
      scope: { writable_paths: ["src"] },
    },
    name,
    [],
    spec,
  );
  writeJson("docker-run-argv.json", { name, args });

  // Derive expected set from argv (Q2: no preset numeric — from live CapDrop/CapAdd)
  const capDropIdx = args.indexOf("--cap-drop");
  const capDrops: string[] = [];
  if (capDropIdx >= 0) capDrops.push(args[capDropIdx + 1] ?? "");
  const capAdds: string[] = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--cap-add") capAdds.push(args[i + 1] ?? "");
  }
  const securityOpts: string[] = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--security-opt") securityOpts.push(args[i + 1] ?? "");
  }

  // From CapDrop ALL + CapAdd list → expected CapEff bits
  // Linux CAP_DAC_OVERRIDE = 1 → mask bit (1<<1) = 0x2
  const expectedBits: number[] = [];
  const expectedNames: string[] = [];
  for (const cap of capAdds) {
    const norm = cap.replace(/^CAP_/, "").toUpperCase();
    const entry = Object.entries(CAP_NAMES).find(
      ([, n]) => n.replace(/^CAP_/, "") === norm,
    );
    if (entry) {
      const bit = Number(entry[0]);
      expectedBits.push(bit);
      expectedNames.push(entry[1]);
    } else {
      expectedNames.push(`UNMAPPED_${cap}`);
    }
  }
  expectedBits.sort((a, b) => a - b);
  let expectedMask = 0n;
  for (const b of expectedBits) expectedMask |= 1n << BigInt(b);
  const expectedCapEffHex = expectedMask.toString(16).padStart(16, "0");

  writeJson("expected-from-config.json", {
    derivation:
      "From DockerContainerHost.buildArgs: --cap-drop ALL then --cap-add <capAdd??DAC_OVERRIDE>; Linux capability bit index for each CapAdd name → CapEff mask. CapDrop ALL clears all before CapAdd.",
    cap_drop_argv: capDrops,
    cap_add_argv: capAdds,
    security_opt_argv: securityOpts,
    expected_cap_bits: expectedBits,
    expected_cap_names: expectedNames,
    expected_cap_eff_hex: expectedCapEffHex,
    expected_cap_eff_comment_in_source:
      "docker-container-host.ts L77 documents CapEff=0x2 after this config; value re-derived here from CapAdd names, not hard-coded as the sole oracle.",
    dangerous_must_be_absent: [
      "CAP_NET_ADMIN",
      "CAP_SYS_ADMIN",
      "CAP_SYS_PTRACE",
      "CAP_NET_RAW",
      "CAP_SYS_MODULE",
    ],
  });

  const before = listSbxNames();
  const child = spawn("docker", args, {
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stderr = "";
  child.stderr.on("data", (b) => {
    stderr += String(b);
  });

  let inspect: any = null;
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 250));
    const r = dockerOut(["inspect", name, "--format", "{{json .}}"]);
    if (r.status === 0 && r.stdout.trim()) {
      inspect = JSON.parse(r.stdout);
      if (inspect.State?.Running) break;
    }
  }

  if (!inspect?.State?.Running) {
    const fail = {
      scenario: "proc-capeff",
      ok: false,
      error: "container never reached Running",
      stderr_tail: stderr.slice(-800),
      argv: args,
    };
    writeJson("capeff-result.json", fail);
    try {
      dockerOut(["rm", "-f", name]);
    } catch {
      /* ignore */
    }
    try {
      fs.rmSync(work, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
    return fail;
  }

  writeJson("inspect-running-hostconfig.json", {
    name,
    Id: inspect.Id,
    CapDrop: inspect.HostConfig?.CapDrop ?? null,
    CapAdd: inspect.HostConfig?.CapAdd ?? null,
    SecurityOpt: inspect.HostConfig?.SecurityOpt ?? null,
    NetworkMode: inspect.HostConfig?.NetworkMode ?? null,
    Privileged: inspect.HostConfig?.Privileged ?? null,
    AutoRemove: inspect.HostConfig?.AutoRemove ?? null,
    Tmpfs: inspect.HostConfig?.Tmpfs ?? null,
  });

  // Read /proc/self/status inside the container (PID of sleep is 1 under --entrypoint default)
  const statusDump = dockerOut([
    "exec",
    name,
    "sh",
    "-c",
    [
      "echo '=== /proc/self/status (capability lines) ==='",
      "awk '/^Cap(Inh|Prm|Eff|Bnd|Amb)/{print}' /proc/self/status",
      "echo '=== /proc/1/status (capability lines) ==='",
      "awk '/^Cap(Inh|Prm|Eff|Bnd|Amb)/{print}' /proc/1/status",
      "echo '=== id ==='",
      "id",
      "echo '=== which capsh ==='",
      "command -v capsh || echo 'capsh:not_found'",
    ].join("; "),
  ]);
  writeJson("proc-status-raw.json", {
    status: statusDump.status,
    stdout: statusDump.stdout,
    stderr: statusDump.stderr,
  });

  const parseCapLine = (label: string, text: string): string | null => {
    const re = new RegExp(`^${label}:\\s*(\\S+)`, "m");
    const m = text.match(re);
    return m ? m[1] : null;
  };
  const selfText = statusDump.stdout;
  const capEffRaw = parseCapLine("CapEff", selfText);
  const capBndRaw = parseCapLine("CapBnd", selfText);
  const capPrmRaw = parseCapLine("CapPrm", selfText);
  const capInhRaw = parseCapLine("CapInh", selfText);

  const capEff = capEffRaw ? decodeCapHex(capEffRaw) : null;
  const capBnd = capBndRaw ? decodeCapHex(capBndRaw) : null;
  const capPrm = capPrmRaw ? decodeCapHex(capPrmRaw) : null;

  // Optional capsh decode if present in image (alpine usually lacks it)
  let capshDecode: unknown = null;
  if (selfText.includes("capsh") && !selfText.includes("capsh:not_found") && capEffRaw) {
    const d = dockerOut([
      "exec",
      name,
      "sh",
      "-c",
      `capsh --decode=${capEffRaw}`,
    ]);
    capshDecode = { status: d.status, stdout: d.stdout, stderr: d.stderr };
  } else {
    capshDecode = { available: false, note: "alpine image has no capsh; used manual bit decode" };
  }
  writeJson("cap-decode.json", {
    CapEff: { raw: capEffRaw, ...(capEff ?? {}) },
    CapBnd: { raw: capBndRaw, ...(capBnd ?? {}) },
    CapPrm: { raw: capPrmRaw, ...(capPrm ?? {}) },
    CapInh: { raw: capInhRaw },
    capsh: capshDecode,
  });

  // Also run through runInSandbox path (product entry) to capture CapEff in one shot
  const outcome = await runInSandbox(host, {
    worktreeRoot: work,
    argv: [
      "sh",
      "-c",
      "awk '/^CapEff/{print \"CAPEFF=\"$2} /^CapBnd/{print \"CAPBND=\"$2} /^CapPrm/{print \"CAPPRM=\"$2}' /proc/self/status",
    ],
    networkPolicy: "DENY",
    timeoutMs: 30_000,
    mountMode: "scoped",
    scope: { writable_paths: ["src"] },
  });
  const witness = sandboxWitness(
    host,
    {
      worktreeRoot: work,
      argv: ["sh", "-c", "true"],
      timeoutMs: 30_000,
      mountMode: "scoped",
      scope: { writable_paths: ["src"] },
    },
    outcome,
  );
  writeJson("runInSandbox-outcome.json", {
    via: outcome.via,
    exitCode: outcome.exitCode,
    durationMs: outcome.durationMs,
    mountMode: outcome.mountMode,
    mountCount: outcome.mountCount,
    stdout: outcome.stdout,
    stderr_tail: (outcome.stderr || "").slice(-400),
    witness: {
      host_kind: witness.host_kind,
      via: witness.via,
      exit_code: witness.exit_code,
      mount_mode: witness.mount_mode,
    },
  });

  // Stop long-running inspect container
  dockerOut(["rm", "-f", name]);
  try {
    await new Promise<void>((resolve) => {
      child.on("exit", () => resolve());
      setTimeout(resolve, 2000);
    });
  } catch {
    /* ignore */
  }

  const after = listSbxNames();
  const leftover = after.filter((n) => n.includes("p146c") || !before.includes(n));

  const inspectCapDrop = (inspect.HostConfig?.CapDrop ?? []).map(String);
  const inspectCapAdd = (inspect.HostConfig?.CapAdd ?? []).map(String);
  const inspectSecOpt = (inspect.HostConfig?.SecurityOpt ?? []).map(String);

  const effMatchesExpected =
    capEff !== null &&
    capEff.raw.toLowerCase() === expectedCapEffHex.toLowerCase();
  const dangerousPresent = (capEff?.names ?? []).filter((n) =>
    [
      "CAP_NET_ADMIN",
      "CAP_SYS_ADMIN",
      "CAP_SYS_PTRACE",
      "CAP_NET_RAW",
      "CAP_SYS_MODULE",
    ].includes(n),
  );
  const onlyExpectedCaps =
    capEff !== null &&
    capEff.names.length === expectedNames.length &&
    expectedNames.every((n) => capEff.names.includes(n));

  const hostConfigMatches =
    inspectCapDrop.map((s) => s.toUpperCase()).includes("ALL") &&
    inspectCapAdd.some((s) => s.replace(/^CAP_/, "").toUpperCase() === "DAC_OVERRIDE") &&
    inspectSecOpt.some((s) => s.includes("no-new-privileges"));

  const ok =
    effMatchesExpected &&
    onlyExpectedCaps &&
    dangerousPresent.length === 0 &&
    hostConfigMatches &&
    leftover.length === 0 &&
    outcome.via === "exit" &&
    outcome.exitCode === 0;

  const result = {
    scenario: "proc-capeff",
    ok,
    tip: TIP,
    image: IMAGE,
    checks: {
      cap_eff_raw: capEffRaw,
      cap_eff_decoded_names: capEff?.names ?? null,
      expected_cap_eff_hex: expectedCapEffHex,
      expected_cap_names: expectedNames,
      cap_eff_matches_expected_hex: effMatchesExpected,
      only_expected_caps: onlyExpectedCaps,
      dangerous_present: dangerousPresent,
      cap_bnd_raw: capBndRaw,
      cap_bnd_decoded_names: capBnd?.names ?? null,
      hostconfig_capdrop: inspectCapDrop,
      hostconfig_capadd: inspectCapAdd,
      hostconfig_securityopt: inspectSecOpt,
      hostconfig_matches_config: hostConfigMatches,
      leftover_p146_containers: leftover,
      runInSandbox_via: outcome.via,
      runInSandbox_exitCode: outcome.exitCode,
      runInSandbox_stdout: outcome.stdout,
    },
    note:
      "Q2: expected CapEff derived from CapAdd names → Linux bit indices; not a hard-coded oracle. Source comment CapEff=0x2 is consistent with CapAdd=[DAC_OVERRIDE] only.",
  };
  writeJson("capeff-result.json", result);

  try {
    fs.rmSync(work, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
  return result;
}

async function main() {
  const dockerVersion = dockerOut(["version", "--format", "{{json .}}"]);
  let dockerVersionJson: unknown = null;
  try {
    dockerVersionJson = JSON.parse(dockerVersion.stdout || "null");
  } catch {
    dockerVersionJson = { raw: dockerVersion.stdout };
  }
  writeJson("meta.json", {
    started_at_hkt: new Date().toLocaleString("zh-CN", {
      timeZone: "Asia/Hong_Kong",
      hour12: false,
    }),
    tip: TIP,
    cwd: process.cwd(),
    image: IMAGE,
    evidence_dir: EVID,
    docker_version: dockerVersionJson,
    note: "Isolated measurement; does not touch Daemons 3002-3012 or /Users/tina/IDE",
  });

  // smoke: host available
  const host = new DockerContainerHost({ image: IMAGE, namePrefix: "stagent-sbx-p146s" });
  writeJson("smoke-host.json", { kind: host.kind, image: IMAGE });

  const result = await measureCapEff();
  writeJson("summary.json", {
    ok: result.ok === true,
    scenario: result.scenario,
    cap_eff: (result as any).checks?.cap_eff_raw ?? null,
    expected: (result as any).checks?.expected_cap_eff_hex ?? null,
    dangerous_present: (result as any).checks?.dangerous_present ?? null,
    finished_at_hkt: new Date().toLocaleString("zh-CN", {
      timeZone: "Asia/Hong_Kong",
      hour12: false,
    }),
  });
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exitCode = 2;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
