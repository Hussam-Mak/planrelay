import { execFile } from "node:child_process";
import { mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import { assertUnchanged, gitFingerprint } from "../src/git-guard.js";

const execFileAsync = promisify(execFile);

describe("Git mutation guard", () => {
  it("detects content changes even when a file was already uncommitted", async () => {
    const cwd = await mkdtemp(path.join(os.tmpdir(), "planrelay-git-"));
    await execFileAsync("git", ["init"], { cwd });
    const file = path.join(cwd, "already-dirty.txt");
    await writeFile(file, "before\n", "utf8");
    const before = await gitFingerprint(cwd);
    await writeFile(file, "after\n", "utf8");
    const after = await gitFingerprint(cwd);

    expect(before).toBeDefined();
    expect(after).toBeDefined();
    expect(before).not.toBe(after);
    expect(() => assertUnchanged(before, after)).toThrow(/changed the Git working tree/);
  });
});
