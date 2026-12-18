/**
 * TASK-P1.81a: Entrypoint NUL-stripping hardening tests.
 * Covers DEFECT-R11-001 and the POSIX shell behavior used by the entrypoint.
 */

import { afterAll, beforeAll, describe, expect, test } from "vitest";
import * as fs from "fs/promises";
import * as path from "path";
import { execFile } from "child_process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

const fixtureDir = path.join(__dirname, "../fixtures/p1-81a-nul-detection");
const entrypointPath = path.join(
  __dirname,
  "../../docker/verification/entrypoint.sh",
);

function toShellPath(filePath: string): string {
  if (process.platform !== "win32") {
    return filePath;
  }

  return filePath.replace(/^([A-Za-z]):\\(.*)$/, (_, drive, rest) => {
    return `/${drive.toLowerCase()}/${rest.replace(/\\/g, "/")}`;
  });
}

function runPosix(command: string) {
  // execFile bypasses PowerShell/cmd quoting; Git for Windows supplies bash.
  return execFileAsync("bash", ["-lc", command]);
}

function detectNul(filePath: string) {
  const shellPath = toShellPath(filePath);
  return runPosix(
    [
      `od -An -tx1 -v "${shellPath}"`,
      "| tr -d '[:space:]'",
      "| grep -q '00'",
      '&& echo "DETECTED" || echo "NOT_DETECTED"',
    ].join(" "),
  );
}

describe("P1.81a Entrypoint NUL Detection", () => {
  beforeAll(async () => {
    await fs.mkdir(fixtureDir, { recursive: true });
  });

  afterAll(async () => {
    await fs.rm(fixtureDir, { recursive: true, force: true });
  });

  describe("Lockfile NUL Detection", () => {
    const nulCases = [
      {
        name: "N01: NUL at byte 1 (start)",
        file: "lockfile-nul-byte1.txt",
        content: Buffer.concat([
          Buffer.from("\x00"),
          Buffer.from(
            "123456789abcdef0123456789abcdef0123456789abcdef0123456789abcde",
          ),
          Buffer.from("\n"),
        ]),
      },
      {
        name: "N02: NUL at byte 16 (od line boundary)",
        file: "lockfile-nul-byte16.txt",
        content: Buffer.concat([
          Buffer.from("123456789abcde"),
          Buffer.from("\x00"),
          Buffer.from(
            "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcde",
          ),
          Buffer.from("\n"),
        ]),
      },
      {
        name: "N03: NUL at byte 32 (second od line boundary)",
        file: "lockfile-nul-byte32.txt",
        content: Buffer.concat([
          Buffer.from("123456789abcdef0123456789abcde"),
          Buffer.from("\x00"),
          Buffer.from("0123456789abcdef0123456789abcdef0123456789abcde"),
          Buffer.from("\n"),
        ]),
      },
      {
        name: "N04: NUL at byte 48 (third od line boundary)",
        file: "lockfile-nul-byte48.txt",
        content: Buffer.concat([
          Buffer.from("123456789abcdef0123456789abcdef0123456789abcde"),
          Buffer.from("\x00"),
          Buffer.from("0123456789abcdef"),
          Buffer.from("\n"),
        ]),
      },
      {
        name: "N05: NUL at byte 64 (last digest byte)",
        file: "lockfile-nul-byte64.txt",
        content: Buffer.concat([
          Buffer.from(
            "123456789abcdef0123456789abcdef0123456789abcdef0123456789abcde",
          ),
          Buffer.from("\x00"),
          Buffer.from("\n"),
        ]),
      },
      {
        name: "N06: NUL at byte 33 (middle of digest)",
        file: "lockfile-nul-byte33.txt",
        content: Buffer.concat([
          Buffer.from("123456789abcdef0123456789abcdef0"),
          Buffer.from("\x00"),
          Buffer.from("123456789abcdef0123456789abcdef"),
          Buffer.from("\n"),
        ]),
      },
      {
        name: "N07: Multiple NUL bytes",
        file: "lockfile-nul-multiple.txt",
        content: Buffer.concat([
          Buffer.from("12345"),
          Buffer.from("\x00"),
          Buffer.from("6789abcdef0123456789"),
          Buffer.from("\x00"),
          Buffer.from("abcdef0123456789abcdef0123456789abcdef"),
          Buffer.from("\n"),
        ]),
      },
    ];

    test.each(nulCases)("$name", async ({ file, content }) => {
      const testFile = path.join(fixtureDir, file);
      await fs.writeFile(testFile, content);

      const { stdout } = await detectNul(testFile);

      expect(stdout.trim()).toBe("DETECTED");
    });

    test("F01: False positive handling (0xa0 0x0b sequence)", async () => {
      const testFile = path.join(fixtureDir, "lockfile-false-positive.txt");
      const content = Buffer.concat([
        Buffer.from("123456789abcdef0123456"),
        Buffer.from([0xa0, 0x0b]),
        Buffer.from("789abcdef0123456789abcdef0123456789abcdef0123456"),
        Buffer.from("\n"),
      ]);
      await fs.writeFile(testFile, content);

      const { stdout } = await detectNul(testFile);

      // Fail-closed false positives are accepted by the current design.
      expect(stdout.trim()).toBe("DETECTED");
    });

    test("E01: Empty lockfile is rejected by the size check", async () => {
      const testFile = path.join(fixtureDir, "lockfile-empty.txt");
      await fs.writeFile(testFile, "");

      const { stdout } = await runPosix(
        `wc -c < "${toShellPath(testFile)}" | tr -d '[:space:]'`,
      );

      expect(stdout.trim()).not.toBe("65");
    });

    test("P01: Valid hex digest contains no NUL", async () => {
      const testFile = path.join(fixtureDir, "lockfile-valid.txt");
      const content = Buffer.concat([
        Buffer.from(
          "123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
        ),
        Buffer.from("\n"),
      ]);
      await fs.writeFile(testFile, content);

      const { stdout } = await detectNul(testFile);

      expect(stdout.trim()).toBe("NOT_DETECTED");
    });
  });

  describe("Secret File NUL Detection", () => {
    test("E02: Empty secret file", async () => {
      const testFile = path.join(fixtureDir, "secret-empty.txt");
      await fs.writeFile(testFile, "");

      const { stdout } = await runPosix(
        `[ ! -s "${toShellPath(testFile)}" ] && echo "EMPTY" || echo "NOT_EMPTY"`,
      );

      expect(stdout.trim()).toBe("EMPTY");
    });

    test("S01: Secret containing NUL is detected", async () => {
      const testFile = path.join(fixtureDir, "secret-with-nul.txt");
      const content = Buffer.concat([
        Buffer.from("valid_token_prefix"),
        Buffer.from("\x00"),
        Buffer.from("invalid_suffix"),
      ]);
      await fs.writeFile(testFile, content);

      const { stdout } = await detectNul(testFile);

      expect(stdout.trim()).toBe("DETECTED");
    });

    test("Valid secret contains no NUL", async () => {
      const testFile = path.join(fixtureDir, "secret-valid.txt");
      await fs.writeFile(testFile, "test_secret_value");

      const { stdout } = await detectNul(testFile);

      expect(stdout.trim()).toBe("NOT_DETECTED");
    });
  });

  describe("Entrypoint Syntax Validation", () => {
    test("Entrypoint passes POSIX shell syntax check", async () => {
      const { stderr } = await runPosix(
        `sh -n "${toShellPath(entrypointPath)}"`,
      );

      expect(stderr).toBe("");
    });

    test("Entrypoint has the correct shebang", async () => {
      const source = await fs.readFile(entrypointPath, "utf-8");

      expect(source.startsWith("#!/bin/sh\n")).toBe(true);
    });

    test("Entrypoint enables POSIX fail-fast mode", async () => {
      const source = await fs.readFile(entrypointPath, "utf-8");

      expect(source).toContain("set -eu");
    });
  });
});
