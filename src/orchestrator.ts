import { gitFingerprint, assertUnchanged } from "./git-guard.js";
import { debatePrompt, proposalPrompt, ratificationPrompt, synthesisPrompt } from "./prompts.js";
import { relativeForPrompt, saveSession } from "./session.js";
import type { AgentId, AgentRunner, PlanRelayConfig, RunContext, SessionData, Turn } from "./types.js";

export type ProgressEvent =
  | { type: "phase"; message: string }
  | { type: "turn"; turn: Turn }
  | { type: "saved"; file: string }
  | { type: "warning"; message: string };

export interface OrchestratorOptions {
  cwd: string;
  session: SessionData;
  sessionFile: string;
  config: PlanRelayConfig;
  agents: AgentRunner[];
  onProgress?: (event: ProgressEvent) => void;
}

function agentMap(agents: AgentRunner[]): Record<AgentId, AgentRunner> {
  const cursor = agents.find((agent) => agent.id === "cursor");
  const claude = agents.find((agent) => agent.id === "claude");
  if (!cursor || !claude) throw new Error("PlanRelay requires both Cursor and Claude agents.");
  return { cursor, claude };
}

function context(options: OrchestratorOptions, phase: Turn["phase"], round: number): RunContext {
  return {
    cwd: options.cwd,
    sessionFile: options.sessionFile,
    phase,
    round,
    timeoutMs: options.config.timeoutMs,
    maxOutputCharacters: options.config.maxOutputCharacters
  };
}

function turn(agent: AgentId, round: number, phase: Turn["phase"], response: Turn["response"], rawOutput: string): Turn {
  return { agent, round, phase, response, rawOutput, createdAt: new Date().toISOString() };
}

async function persist(options: OrchestratorOptions): Promise<void> {
  const file = await saveSession(options.cwd, options.session);
  options.onProgress?.({ type: "saved", file });
}

async function guardRun<T>(cwd: string, operation: () => Promise<T>): Promise<T> {
  const before = await gitFingerprint(cwd);
  const result = await operation();
  const after = await gitFingerprint(cwd);
  assertUnchanged(before, after);
  return result;
}

export async function orchestrate(options: OrchestratorOptions): Promise<SessionData> {
  const agents = agentMap(options.agents);
  const sharedFile = relativeForPrompt(options.cwd, options.sessionFile);

  options.onProgress?.({ type: "phase", message: "Running independent proposals" });
  const proposalResults = await guardRun(options.cwd, () =>
    Promise.all(
      (["cursor", "claude"] as const).map(async (id) => ({
        id,
        result: await agents[id].run(proposalPrompt(id, sharedFile), context(options, "proposal", 1))
      }))
    )
  );
  for (const { id, result } of proposalResults) {
    const nextTurn = turn(id, 1, "proposal", result.response, result.rawOutput);
    options.session.turns.push(nextTurn);
    options.onProgress?.({ type: "turn", turn: nextTurn });
  }
  await persist(options);

  let consensus = false;
  for (let round = 2; round <= options.session.maxRounds + 1; round += 1) {
    options.onProgress?.({ type: "phase", message: `Running debate round ${round - 1}` });
    const results = await guardRun(options.cwd, () =>
      Promise.all(
        (["cursor", "claude"] as const).map(async (id) => ({
          id,
          result: await agents[id].run(debatePrompt(id, round - 1, sharedFile), context(options, "debate", round))
        }))
      )
    );
    for (const { id, result } of results) {
      const nextTurn = turn(id, round, "debate", result.response, result.rawOutput);
      options.session.turns.push(nextTurn);
      options.onProgress?.({ type: "turn", turn: nextTurn });
    }
    await persist(options);
    consensus = results.every(({ result }) => result.response.verdict === "consensus");
    const blocked = results.some(({ result }) => result.response.verdict === "blocked");
    const questions = results.flatMap(({ result }) => result.response.questionsForHuman);
    if (blocked || questions.length > 0) {
      options.session.status = "NEEDS_HUMAN_DECISION";
      await persist(options);
      return options.session;
    }
    if (consensus) break;
  }

  if (!consensus) {
    options.session.status = "NEEDS_HUMAN_DECISION";
    options.session.warnings.push("The agents did not reach consensus within the configured debate limit.");
    await persist(options);
    return options.session;
  }

  options.session.status = "CONSENSUS_REACHED";
  await persist(options);
  const chairId = options.config.chair;
  const reviewerId: AgentId = chairId === "claude" ? "cursor" : "claude";

  options.onProgress?.({ type: "phase", message: `${chairId} is synthesizing the final plan` });
  const synthesis = await guardRun(options.cwd, () =>
    agents[chairId].runFinalPlan(synthesisPrompt(chairId, sharedFile), context(options, "synthesis", options.session.maxRounds + 2))
  );
  options.session.finalPlan = synthesis.plan;
  await persist(options);

  options.onProgress?.({ type: "phase", message: `${reviewerId} is ratifying the final plan` });
  const ratification = await guardRun(options.cwd, () =>
    agents[reviewerId].run(
      ratificationPrompt(reviewerId, sharedFile),
      context(options, "ratification", options.session.maxRounds + 3)
    )
  );
  const ratificationTurn = turn(
    reviewerId,
    options.session.maxRounds + 3,
    "ratification",
    ratification.response,
    ratification.rawOutput
  );
  options.session.turns.push(ratificationTurn);
  options.onProgress?.({ type: "turn", turn: ratificationTurn });

  if (ratification.response.verdict === "consensus") {
    const hasHumanQuestions =
      (options.session.finalPlan?.unresolvedQuestions.length ?? 0) > 0 || ratification.response.questionsForHuman.length > 0;
    options.session.status = hasHumanQuestions ? "NEEDS_HUMAN_DECISION" : "AWAITING_USER_APPROVAL";
    if (!hasHumanQuestions) options.session.ratifiedBy = reviewerId;
  } else {
    options.session.status = "NEEDS_HUMAN_DECISION";
    options.session.warnings.push(`${reviewerId} did not ratify the synthesized plan.`);
  }
  await persist(options);
  return options.session;
}
