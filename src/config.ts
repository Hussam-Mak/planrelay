import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import type { PlanRelayConfig } from "./types.js";

export const CONFIG_FILENAME = ".planrelay.json";

const agentConfigSchema = z.object({
  command: z.string().min(1),
  model: z.string().min(1).optional(),
  extraArgs: z.array(z.string()).default([])
});

const configSchema = z.object({
  version: z.literal(1),
  maxRounds: z.number().int().min(1).max(10),
  timeoutMs: z.number().int().min(1_000).max(3_600_000),
  maxOutputCharacters: z.number().int().min(1_000).max(1_000_000),
  chair: z.enum(["cursor", "claude"]),
  agents: z.object({ cursor: agentConfigSchema, claude: agentConfigSchema })
});

export const defaultConfig: PlanRelayConfig = {
  version: 1,
  maxRounds: 3,
  timeoutMs: 300_000,
  maxOutputCharacters: 80_000,
  chair: "claude",
  agents: {
    cursor: { command: "agent", extraArgs: [] },
    claude: { command: "claude", extraArgs: [] }
  }
};

export async function loadConfig(cwd: string): Promise<PlanRelayConfig> {
  const configPath = path.join(cwd, CONFIG_FILENAME);
  if (!existsSync(configPath)) return structuredClone(defaultConfig);
  const input = JSON.parse(await readFile(configPath, "utf8")) as unknown;
  return configSchema.parse(input) as PlanRelayConfig;
}

export async function writeDefaultConfig(cwd: string): Promise<string> {
  const configPath = path.join(cwd, CONFIG_FILENAME);
  if (!existsSync(configPath)) {
    await writeFile(configPath, `${JSON.stringify(defaultConfig, null, 2)}\n`, "utf8");
  }
  return configPath;
}
