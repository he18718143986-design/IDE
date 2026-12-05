/**
 * TASK-P1.48 隔离实测脚本（只读产品代码；不启动现场 Daemon；不占用 3002–3012）。
 *
 * 口径：
 * - 直读对照：orchestrator.runWorker P1.36 占位客户端（L1872–L1881）已解 Key 门禁；
 *   container-cli-executor 默认 networkPolicy=DENY；docker-container-host DENY→--network none。
 * - 实测：经 DockerContainerHost.buildArgs（产品拼装）启 Running 容器，读 HostConfig.NetworkMode，
 *   并在容器内跑 curl / DNS / 直连 IP 探针——全部应失败（NetworkMode=none 运行时实证，非仅配置断言）。
 * - 另经 runInSandbox / executeContainerCli：无 Key 环境跑预设命令（写 Worktree 文件），证明
 *   OFFLINE 可进围栏跑命令且不注入模型密钥。
 * - 不改 SANDBOX_ENFORCED/DENY 语义；不引入代理/sidecar；不动 /Users/tina/IDE。
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { DockerContainerHost } from "../../daemon/worker/cli-host/docker-container-host.ts";
import { OPENHANDS_IMAGE } from "../../daemon/worker/cli-host/openhands-adapter.ts";
import {
  resolveScopedMounts,
  runInSandbox,
} from "../../daemon/worker/sandbox/container-host.ts";
import { executeContainerCli } from "../../daemon/worker/sandbox/container-cli-executor.ts";

const EVID =
  process.env.P148_EVIDENCE_DIR ??
  path.join(os.tmpdir(), "p148-measure-evidence");
const TIP = process.env.P148_TIP ?? "unknown";
/** curl 探针用 OpenHands 钉死摘要镜像（本地已有 curl）；alpine 无 curl。 */
const CURL_IMAGE = process.env.P148_CURL_IMAGE ?? OPENHANDS_IMAGE;
/** 预设命令 / wget·DNS·IP 用 alpine（与 P1.46 同源）。 */
const ALPINE_IMAGE = process.env.P148_ALPINE_IMAGE ?? "alpine:3.20";

fs.mkdirSync(EVID, { recursive: true });

function writeJson(name: string, data: unknown) {
  const p = path.join(EVID, name);
  fs.writeFileSync(p, JSON.stringify(data, null, 2) + "\n", "utf8");
  return p;
}

function writeText(name: string, text: string) {
  const p = path.join(EVID, name);
  fs.writeFileSync(p, text.endsWith("\n") ? text : text + "\n", "utf8");
  return p;
}

function dockerOut(args: string[]): {
  status: number | null;
  stdout: string;
  stderr: string;
} {
  const r = spawnSync("docker", args, { encoding: "utf8" });
  return {
    status: r.status,
    stdout: r.stdout || "",
    stderr: r.stderr || "",
  };
}

function listListenPorts(): string {
  const r = spawnSync(
    "bash",
    [
      "-lc",
      "lsof -nP -iTCP:3002-3012 -sTCP:LISTEN 2>/dev/null | awk 'NR==1 || /LISTEN/' || true",
    ],
    { encoding: "utf8" },
  );
  return r.stdout || "";
}

function stripKeyEnv(): Record<string, string | undefined> {
  const keys = [
    "OPENAI_API_KEY",
    "LLM_API_KEY",
    "ANTHROPIC_API_KEY",
    "CURSOR_API_KEY",
  ] as const;
  const saved: Record<string, string | undefined> = {};
  for (const k of keys) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
  return saved;
}

function restoreKeyEnv(saved: Record<string, string | undefined>) {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}

async function waitRunning(
  name: string,
  stderrBuf: { text: string },
): Promise<any | null> {
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 250));
    const r = dockerOut(["inspect", name, "--format", "{{json .}}"]);
    if (r.status === 0 && r.stdout.trim()) {
      const inspect = JSON.parse(r.stdout);
      if (inspect.State?.Running) return inspect;
    }
  }
  return null;
}

async function measureEgressWithImage(opts: {
  label: string;
  image: string;
  probes: { id: string; argv: string[]; expectFail: boolean }[];
}): Promise<Record<string, unknown>> {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), `p148-${opts.label}-wt-`));
  fs.mkdirSync(path.join(work, "src"), { recursive: true });
  fs.mkdirSync(path.join(work, ".git"), { recursive: true });
  fs.writeFileSync(path.join(work, ".git", "HEAD"), "ref: refs/heads/main\n");
  fs.writeFileSync(path.join(work, "src", "probe.txt"), "p148\n");

  const host = new DockerContainerHost({
    image: opts.image,
    namePrefix: `stagent-sbx-p148-${opts.label}`,
    capAdd: ["DAC_OVERRIDE"],
  });

  const spec = resolveScopedMounts(work, ["src"], {
    containerWorkRoot: "/work",
    mode: "scoped",
  });

  const name = `stagent-sbx-p148-${opts.label}-${Date.now().toString(36)}`;
  // Product buildArgs with DENY; argv is just the sleep duration because we force --entrypoint sleep
  // so both alpine and OpenHands images stay Running for exec probes.
  const args = host.buildArgs(
    {
      worktreeRoot: work,
      argv: ["45"],
      networkPolicy: "DENY",
      mountMode: "scoped",
      scope: { writable_paths: ["src"] },
    },
    name,
    [],
    spec,
  );

  const forceArgs = [...args];
  let imgAt = forceArgs.indexOf(opts.image);
  if (imgAt < 0) {
    imgAt = forceArgs.findIndex(
      (a) =>
        a === opts.image ||
        a.startsWith("alpine") ||
        a.includes("openhands") ||
        a.includes("@sha256:"),
    );
  }
  if (imgAt < 0) {
    throw new Error(`could not locate image token in buildArgs for ${opts.image}`);
  }
  // docker run ... --entrypoint sleep <image> 45
  forceArgs.splice(imgAt, 0, "--entrypoint", "sleep");

  writeJson(`docker-run-argv-${opts.label}.json`, {
    name,
    image: opts.image,
    args: forceArgs,
    product_buildArgs_before_entrypoint_override: args,
    note: "HostConfig/NetworkMode come from product DockerContainerHost.buildArgs (DENY→none). --entrypoint sleep only so the container stays Running for exec probes; does not change network mode.",
  });

  const child = spawn("docker", forceArgs, {
    stdio: ["ignore", "pipe", "pipe"],
  });
  const stderrBuf = { text: "" };
  child.stderr.on("data", (b) => {
    stderrBuf.text += String(b);
  });

  const inspect = await waitRunning(name, stderrBuf);
  if (!inspect) {
    const fail = {
      label: opts.label,
      ok: false,
      error: "container never reached Running",
      stderr_tail: stderrBuf.text.slice(-1200),
    };
    writeJson(`egress-${opts.label}-result.json`, fail);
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

  const hostConfig = {
    name,
    Id: inspect.Id,
    NetworkMode: inspect.HostConfig?.NetworkMode ?? null,
    CapDrop: inspect.HostConfig?.CapDrop ?? null,
    CapAdd: inspect.HostConfig?.CapAdd ?? null,
    SecurityOpt: inspect.HostConfig?.SecurityOpt ?? null,
    Privileged: inspect.HostConfig?.Privileged ?? null,
  };
  writeJson(`inspect-running-hostconfig-${opts.label}.json`, hostConfig);

  const probeResults: Record<string, unknown>[] = [];
  for (const probe of opts.probes) {
    const exec = dockerOut(["exec", name, ...probe.argv]);
    const combined = `${exec.stdout}\n${exec.stderr}`.trim();
    const failed =
      exec.status !== 0 ||
      /could not resolve|network is unreachable|network unreachable|temporary failure in name resolution|failed to connect|connection refused|timed out|timeout|no route to host/i.test(
        combined,
      );
    probeResults.push({
      id: probe.id,
      argv: probe.argv,
      status: exec.status,
      stdout: exec.stdout.slice(0, 2000),
      stderr: exec.stderr.slice(0, 2000),
      expectFail: probe.expectFail,
      observedFail: failed,
      pass: probe.expectFail ? failed : !failed && exec.status === 0,
    });
  }

  writeText(
    `probe-raw-${opts.label}.txt`,
    probeResults
      .map(
        (p) =>
          `### ${p.id}\nstatus=${p.status}\n--- stdout ---\n${p.stdout}\n--- stderr ---\n${p.stderr}\n`,
      )
      .join("\n"),
  );

  try {
    dockerOut(["rm", "-f", name]);
  } catch {
    /* ignore */
  }
  try {
    child.kill("SIGKILL");
  } catch {
    /* ignore */
  }
  try {
    fs.rmSync(work, { recursive: true, force: true });
  } catch {
    /* ignore */
  }

  const allPass = probeResults.every((p) => p.pass === true);
  const result = {
    label: opts.label,
    ok: allPass && hostConfig.NetworkMode === "none",
    NetworkMode: hostConfig.NetworkMode,
    network_mode_is_none: hostConfig.NetworkMode === "none",
    probes: probeResults,
  };
  writeJson(`egress-${opts.label}-result.json`, result);
  return result;
}

async function measurePresetCommandNoKey(): Promise<Record<string, unknown>> {
  const saved = stripKeyEnv();
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "p148-preset-wt-"));
  fs.mkdirSync(path.join(work, "src"), { recursive: true });
  fs.mkdirSync(path.join(work, ".git"), { recursive: true });
  fs.writeFileSync(path.join(work, ".git", "HEAD"), "ref: refs/heads/main\n");

  const host = new DockerContainerHost({
    image: ALPINE_IMAGE,
    namePrefix: "stagent-sbx-p148-preset",
    capAdd: ["DAC_OVERRIDE"],
  });

  // Product bridge: executeContainerCli defaults DENY; no OPENAI/LLM keys in env
  let cliResult: Record<string, unknown>;
  try {
    const outcome = await executeContainerCli({
      host,
      worktreeRoot: work,
      argv: [
        "sh",
        "-c",
        "echo p148-preset-ok > /work/src/preset-out.txt && cat /work/src/preset-out.txt",
      ],
      expectedArtifacts: ["src/preset-out.txt"],
      declaredControlMode: "SANDBOX_ENFORCED",
      // networkPolicy omitted → DENY
      mountMode: "scoped",
      scope: { writable_paths: ["src"] },
      timeoutMs: 60_000,
    });
    cliResult = {
      ok: true,
      evidenceControlMode: outcome.evidenceControlMode,
      sandbox_via: outcome.sandbox?.via ?? null,
      sandbox_exit: outcome.sandbox?.exit_code ?? null,
      sandbox_host_kind: outcome.sandbox?.host_kind ?? null,
      evidence_note: "NetworkMode=none proven in inspect-running-hostconfig-*.json (runtime), not a SandboxWitness field",
      artifact_path: outcome.changes?.[0]?.path ?? null,
      artifact_content: outcome.changes?.[0]?.content?.slice(0, 200) ?? null,
      log_tail: (outcome.log ?? []).slice(-5),
      env_keys_present: {
        OPENAI_API_KEY: process.env.OPENAI_API_KEY !== undefined,
        LLM_API_KEY: process.env.LLM_API_KEY !== undefined,
      },
    };
  } catch (error) {
    cliResult = {
      ok: false,
      error: String((error as Error)?.message ?? error).slice(0, 1500),
    };
  }

  // Also runInSandbox direct path for witness
  let sandboxResult: Record<string, unknown>;
  try {
    const out = await runInSandbox(
      host,
      {
        worktreeRoot: work,
        argv: ["sh", "-c", "echo runInSandbox-ok"],
        networkPolicy: "DENY",
        mountMode: "scoped",
        scope: { writable_paths: ["src"] },
        timeoutMs: 60_000,
      },
    );
    sandboxResult = {
      ok: out.via === "exit" && out.exitCode === 0,
      via: out.via,
      exitCode: out.exitCode,
      stdout: out.stdout.slice(0, 500),
      stderr: out.stderr.slice(0, 500),
      durationMs: out.durationMs,
    };
  } catch (error) {
    sandboxResult = {
      ok: false,
      error: String((error as Error)?.message ?? error).slice(0, 1500),
    };
  }

  restoreKeyEnv(saved);
  try {
    fs.rmSync(work, { recursive: true, force: true });
  } catch {
    /* ignore */
  }

  const result = {
    scenario: "preset-command-no-key",
    ok: cliResult.ok === true && sandboxResult.ok === true,
    executeContainerCli: cliResult,
    runInSandbox: sandboxResult,
  };
  writeJson("preset-command-no-key.json", result);
  return result;
}

async function main() {
  const started = new Date().toLocaleString("zh-CN", {
    timeZone: "Asia/Hong_Kong",
  });
  const portsBefore = listListenPorts();
  writeText("daemon-listen-ports-before.txt", portsBefore);

  const dockerVersion = (() => {
    const r = dockerOut(["version", "--format", "{{json .}}"]);
    try {
      return JSON.parse(r.stdout);
    } catch {
      return { raw: r.stdout, stderr: r.stderr, status: r.status };
    }
  })();

  writeJson("meta.json", {
    started_at_hkt: started,
    tip: TIP,
    cwd: process.cwd(),
    alpine_image: ALPINE_IMAGE,
    curl_image: CURL_IMAGE,
    evidence_dir: EVID,
    docker_version: dockerVersion,
    note: "Isolation measure for TASK-P1.48. Does not touch live Daemons 3002–3012 or /Users/tina/IDE. No secrets copied.",
  });

  // 1) Preset command without keys via product executeContainerCli
  const preset = await measurePresetCommandNoKey();

  // 2) Alpine: DNS + direct IP + HTTP(wget) under product DENY NetworkMode
  const alpineEgress = await measureEgressWithImage({
    label: "alpine",
    image: ALPINE_IMAGE,
    probes: [
      {
        id: "dns-nslookup-example.com",
        argv: ["nslookup", "example.com"],
        expectFail: true,
      },
      {
        id: "dns-getent-hosts-example.com",
        argv: ["getent", "hosts", "example.com"],
        expectFail: true,
      },
      {
        id: "direct-ip-wget-1.1.1.1",
        argv: ["wget", "-q", "-O-", "--timeout=3", "http://1.1.1.1"],
        expectFail: true,
      },
      {
        id: "direct-ip-nc-8.8.8.8-53",
        argv: ["nc", "-z", "-w", "3", "8.8.8.8", "53"],
        expectFail: true,
      },
      {
        id: "direct-ip-ping-8.8.8.8",
        argv: ["ping", "-c", "1", "-W", "2", "8.8.8.8"],
        expectFail: true,
      },
      {
        id: "http-wget-example.com",
        argv: ["wget", "-q", "-O-", "--timeout=3", "http://example.com"],
        expectFail: true,
      },
      {
        id: "preset-echo-still-works",
        argv: ["sh", "-c", "echo preset-in-none-ok"],
        expectFail: false,
      },
    ],
  });

  // 3) OpenHands image: literal curl under same product DENY NetworkMode
  const curlEgress = await measureEgressWithImage({
    label: "curl-openhands",
    image: CURL_IMAGE,
    probes: [
      {
        id: "curl-https-example.com",
        argv: [
          "curl",
          "-sS",
          "-o",
          "/dev/null",
          "-w",
          "%{http_code}",
          "--connect-timeout",
          "3",
          "--max-time",
          "5",
          "https://example.com",
        ],
        expectFail: true,
      },
      {
        id: "curl-http-1.1.1.1",
        argv: [
          "curl",
          "-sS",
          "-o",
          "/dev/null",
          "-w",
          "%{http_code}",
          "--connect-timeout",
          "3",
          "--max-time",
          "5",
          "http://1.1.1.1",
        ],
        expectFail: true,
      },
      {
        id: "python-urllib-example.com",
        argv: [
          "python3",
          "-c",
          "import urllib.request; urllib.request.urlopen('https://example.com', timeout=3)",
        ],
        expectFail: true,
      },
      {
        id: "getent-hosts-example.com",
        argv: ["getent", "hosts", "example.com"],
        expectFail: true,
      },
    ],
  });

  const portsAfter = listListenPorts();
  writeText("daemon-listen-ports-after.txt", portsAfter);

  const summary = {
    tip: TIP,
    started_at_hkt: started,
    finished_at_hkt: new Date().toLocaleString("zh-CN", {
      timeZone: "Asia/Hong_Kong",
    }),
    preset_command_no_key_ok: preset.ok === true,
    alpine_network_mode_none: alpineEgress.NetworkMode === "none",
    alpine_egress_probes_ok: alpineEgress.ok === true,
    curl_network_mode_none: curlEgress.NetworkMode === "none",
    curl_egress_probes_ok: curlEgress.ok === true,
    overall_ok:
      preset.ok === true &&
      alpineEgress.ok === true &&
      curlEgress.ok === true,
    daemon_ports_unchanged_hint:
      "Compare daemon-listen-ports-before.txt vs after; expected 3002/3003/3005–3012 still LISTEN, 3004 absent.",
  };
  writeJson("summary.json", summary);
  console.log(JSON.stringify(summary, null, 2));
  if (!summary.overall_ok) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  writeJson("fatal-error.json", {
    error: String(err?.stack ?? err),
  });
  process.exitCode = 1;
});
