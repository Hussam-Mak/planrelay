import { mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseSession, renderSession } from "./markdown.js";
import type { SessionData } from "./types.js";

export const PLANRELAY_DIR = ".planrelay";
export const SESSIONS_DIR = path.join(PLANRELAY_DIR, "sessions");

function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 42);
}

export function newSession(task: string, cwd: string, maxRounds: number, now = new Date()): SessionData {
  const timestamp = now.toISOString().replace(/[:.]/g, "-");
  const id = `${timestamp}-${slug(task) || "planning-session"}`;
  return {
    id,
    task,
    repository: path.basename(cwd),
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    status: "PLANNING",
    maxRounds,
    turns: [],
    warnings: []
  };
}

export function sessionPath(cwd: string, sessionId: string): string {
  return path.join(cwd, SESSIONS_DIR, `${sessionId}.md`);
}

export async function saveSession(cwd: string, session: SessionData): Promise<string> {
  const directory = path.join(cwd, SESSIONS_DIR);
  await mkdir(directory, { recursive: true });
  session.updatedAt = new Date().toISOString();
  const target = sessionPath(cwd, session.id);
  const temporary = `${target}.tmp`;
  await writeFile(temporary, renderSession(session), "utf8");
  await rename(temporary, target);
  await writeFile(path.join(cwd, PLANRELAY_DIR, "current"), `${session.id}\n`, "utf8");
  return target;
}

export async function loadSession(file: string): Promise<SessionData> {
  return parseSession(await readFile(file, "utf8"));
}

export async function resolveSessionFile(cwd: string, requested?: string): Promise<string> {
  if (requested) {
    const direct = path.resolve(cwd, requested);
    if (requested.endsWith(".md")) return direct;
    return sessionPath(cwd, requested);
  }
  const current = (await readFile(path.join(cwd, PLANRELAY_DIR, "current"), "utf8")).trim();
  return sessionPath(cwd, current);
}

export async function listSessions(cwd: string): Promise<SessionData[]> {
  try {
    const files = (await readdir(path.join(cwd, SESSIONS_DIR))).filter((file) => file.endsWith(".md"));
    const sessions = await Promise.all(files.map((file) => loadSession(path.join(cwd, SESSIONS_DIR, file))));
    return sessions.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

export function relativeForPrompt(cwd: string, file: string): string {
  return path.relative(cwd, file).split(path.sep).join("/");
}
