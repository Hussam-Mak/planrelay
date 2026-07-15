#!/usr/bin/env node
import { mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Command } from "commander";
import pc from "picocolors";
import { createAgents } from "./agents/index.js";
import { CONFIG_FILENAME, loadConfig, writeDefaultConfig } from "./config.js";
import { errorMessage } from "./errors.js";
import { orchestrate, type ProgressEvent } from "./orchestrator.js";
import {
  PLANRELAY_DIR,
  listSessions,
  loadSession,
  newSession,
  relativeForPrompt,
  resolveSessionFile,
  saveSession,
  sessionPath
} from "./session.js";
import type { AgentRunner, SessionData } from "./types.js";

const program = new Command();

function heading(value: string): void {
  console.log(`\n${pc.bold(pc.cyan(value))}`);
}

function progress(event: ProgressEvent): void {
  if (event.type === "phase") console.log(`${pc.cyan("◆")} ${event.message}`);
  if (event.type === "turn") {
    const label = event.turn.agent === "cursor" ? "Cursor" : "Claude";
    console.log(`${pc.green("✓")} ${pc.bold(label)}: ${event.turn.response.summary}`);
  }
  if (event.type === "warning") console.warn(`${pc.yellow("!")} ${event.message}`);
}

async function ensureLocalIgnore(cwd: string): Promise<void> {
  const directory = path.join(cwd, PLANRELAY_DIR);
  await mkdir(directory, { recursive: true });
  const ignore = path.join(directory, ".gitignore");
  try {
    await readFile(ignore, "utf8");
  } catch {
    await writeFile(ignore, "sessions/\ncurrent\n", "utf8");
  }
}

async function checkAgents(agents: AgentRunner[], cwd: string): Promise<boolean> {
  const results = await Promise.all(agents.map(async (agent) => ({ agent, result: await agent.checkAvailability(cwd) })));
  for (const { agent, result } of results) {
    const marker = result.ok ? pc.green("✓") : pc.red("✗");
    console.log(`${marker} ${pc.bold(agent.id)}: ${result.detail}`);
  }
  return results.every(({ result }) => result.ok);
}

program
  .name("planrelay")
  .description("Make Cursor and Claude Code agree on a plan before code changes.")
  .version("0.1.0");

program
  .command("init")
  .description("Create a PlanRelay configuration in the current repository")
  .action(async () => {
    const cwd = process.cwd();
    const configPath = await writeDefaultConfig(cwd);
    await ensureLocalIgnore(cwd);
    heading("PlanRelay initialized");
    console.log(`Configuration: ${relativeForPrompt(cwd, configPath)}`);
    console.log(`Next: ${pc.bold('planrelay plan "Describe the change"')}`);
  });

program
  .command("doctor")
  .description("Check the repository, configuration, and agent CLIs")
  .action(async () => {
    const cwd = process.cwd();
    heading("PlanRelay doctor");
    try {
      const config = await loadConfig(cwd);
      console.log(`${pc.green("✓")} ${CONFIG_FILENAME}: valid`);
      const ok = await checkAgents(createAgents(config), cwd);
      if (!ok) process.exitCode = 1;
    } catch (error) {
      console.error(`${pc.red("✗")} ${errorMessage(error)}`);
      process.exitCode = 1;
    }
  });

program
  .command("plan")
  .description("Start a read-only planning debate")
  .argument("<task...>", "the coding task to plan")
  .option("-r, --max-rounds <number>", "maximum debate rounds", (value) => Number.parseInt(value, 10))
  .action(async (taskParts: string[], command: { maxRounds?: number }) => {
    const cwd = process.cwd();
    const task = taskParts.join(" ").trim();
    let session: SessionData | undefined;
    try {
      const config = await loadConfig(cwd);
      if (command.maxRounds !== undefined) {
        if (!Number.isInteger(command.maxRounds) || command.maxRounds < 1 || command.maxRounds > 10) {
          throw new Error("--max-rounds must be an integer from 1 through 10.");
        }
        config.maxRounds = command.maxRounds;
      }
      const agents = createAgents(config);
      heading("Checking agents");
      if (!(await checkAgents(agents, cwd))) {
        throw new Error("Both agent CLIs must be installed and authenticated. Run planrelay doctor after fixing setup.");
      }

      await ensureLocalIgnore(cwd);
      session = newSession(task, cwd, config.maxRounds);
      const file = sessionPath(cwd, session.id);
      await saveSession(cwd, session);

      heading("Planning meeting");
      const result = await orchestrate({ cwd, session, sessionFile: file, config, agents, onProgress: progress });
      heading("Result");
      console.log(`Status: ${pc.bold(result.status)}`);
      console.log(`Transcript: ${relativeForPrompt(cwd, file)}`);
      if (result.status === "AWAITING_USER_APPROVAL") {
        console.log(`Review the Final Plan, then run: ${pc.bold(`planrelay approve ${result.id}`)}`);
      } else if (result.status === "NEEDS_HUMAN_DECISION") {
        console.log("Review the open questions and agent concerns in the transcript.");
      }
    } catch (error) {
      if (session) {
        session.status = "FAILED";
        session.warnings.push(errorMessage(error));
        await saveSession(cwd, session).catch(() => undefined);
      }
      console.error(`\n${pc.red("PlanRelay failed:")} ${errorMessage(error)}`);
      process.exitCode = 1;
    }
  });

program
  .command("sessions")
  .description("List planning sessions")
  .action(async () => {
    const sessions = await listSessions(process.cwd());
    heading("Planning sessions");
    if (!sessions.length) {
      console.log("No sessions yet.");
      return;
    }
    for (const session of sessions) {
      console.log(`${pc.bold(session.id)}\n  ${session.status} · ${session.task}`);
    }
  });

program
  .command("show")
  .description("Print the path and summary of a session")
  .argument("[session]", "session ID or Markdown path; defaults to current")
  .action(async (requested?: string) => {
    const cwd = process.cwd();
    const file = await resolveSessionFile(cwd, requested);
    const session = await loadSession(file);
    heading(session.id);
    console.log(`${pc.bold("Status:")} ${session.status}`);
    console.log(`${pc.bold("Task:")} ${session.task}`);
    console.log(`${pc.bold("Transcript:")} ${relativeForPrompt(cwd, file)}`);
    if (session.finalPlan) console.log(`${pc.bold("Plan:")} ${session.finalPlan.summary}`);
  });

program
  .command("approve")
  .description("Explicitly approve a ratified final plan; this does not run implementation")
  .argument("[session]", "session ID or Markdown path; defaults to current")
  .option("--by <name>", "name recorded in the approval")
  .action(async (requested: string | undefined, command: { by?: string }) => {
    const cwd = process.cwd();
    const file = await resolveSessionFile(cwd, requested);
    const session = await loadSession(file);
    if (session.status !== "AWAITING_USER_APPROVAL") {
      throw new Error(`Session cannot be approved while its status is ${session.status}.`);
    }
    session.status = "APPROVED";
    session.approval = {
      approvedAt: new Date().toISOString(),
      approvedBy: command.by ?? os.userInfo().username
    };
    await saveSession(cwd, session);
    heading("Plan approved");
    console.log("No code was changed. Give the Final Plan to your preferred implementation agent when ready.");
    console.log(`Transcript: ${relativeForPrompt(cwd, file)}`);
  });

program.parseAsync(process.argv).catch((error: unknown) => {
  console.error(pc.red(errorMessage(error)));
  process.exitCode = 1;
});
