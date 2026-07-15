import { createHash } from "node:crypto";
import { lstat, readFile } from "node:fs/promises";
import path from "node:path";
import { runProcess } from "./process.js";

async function hashPath(cwd: string, relativePath: string): Promise<string> {
  try {
    const fullPath = path.join(cwd, relativePath);
    const stat = await lstat(fullPath);
    if (stat.isSymbolicLink()) return `${relativePath}:symlink:${stat.size}:${stat.mtimeMs}`;
    if (!stat.isFile()) return `${relativePath}:other:${stat.mode}`;
    const hash = createHash("sha256").update(await readFile(fullPath)).digest("hex");
    return `${relativePath}:file:${hash}`;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code ?? "UNKNOWN";
    return `${relativePath}:missing:${code}`;
  }
}

export async function gitFingerprint(cwd: string): Promise<string | undefined> {
  try {
    const result = await runProcess("git", ["ls-files", "-co", "--exclude-standard", "-z"], {
      cwd,
      timeoutMs: 10_000,
      maxOutputCharacters: 10_000_000
    });
    if (result.exitCode !== 0) return undefined;
    const files = [...new Set(result.stdout.split("\0"))]
      .filter((file) => file && !file.startsWith(".planrelay/sessions/") && file !== ".planrelay/current")
      .sort();
    const fingerprints: string[] = [];
    for (let index = 0; index < files.length; index += 16) {
      fingerprints.push(...(await Promise.all(files.slice(index, index + 16).map((file) => hashPath(cwd, file)))));
    }
    return createHash("sha256").update(fingerprints.join("\n")).digest("hex");
  } catch {
    return undefined;
  }
}

export function assertUnchanged(before: string | undefined, after: string | undefined): void {
  if (before !== undefined && after !== undefined && before !== after) {
    throw new Error("An agent changed the Git working tree during read-only planning. Review git status before continuing.");
  }
}
