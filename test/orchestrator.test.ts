import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { defaultConfig } from "../src/config.js";
import { orchestrate } from "../src/orchestrator.js";
import { loadSession, newSession, saveSession, sessionPath } from "../src/session.js";
import type { AgentId, AgentResponse, AgentRunner, FinalPlan, RunContext } from "../src/types.js";

const response = (verdict: AgentResponse["verdict"], summary: string): AgentResponse => ({
  summary,
  analysis: "Grounded analysis.",
  proposedPlan: ["Inspect the boundary", "Implement the change", "Run tests"],
  agreements: verdict === "consensus" ? ["The ordered plan"] : [],
  concerns: [],
  questionsForHuman: [],
  verdict,
  confidence: 0.9
});

class FakeAgent implements AgentRunner {
  readonly prompts: string[] = [];

  constructor(
    readonly id: AgentId,
    private readonly responses: AgentResponse[],
    private readonly plan?: FinalPlan
  ) {}

  async checkAvailability(): Promise<{ ok: boolean; detail: string }> {
    return { ok: true, detail: "fake" };
  }

  async run(prompt: string, context: RunContext): Promise<{ response: AgentResponse; rawOutput: string }> {
    void context;
    this.prompts.push(prompt);
    const next = this.responses.shift();
    if (!next) throw new Error(`No fake response for ${this.id}`);
    return { response: next, rawOutput: JSON.stringify(next) };
  }

  async runFinalPlan(prompt: string): Promise<{ plan: FinalPlan; rawOutput: string }> {
    this.prompts.push(prompt);
    if (!this.plan) throw new Error(`No fake final plan for ${this.id}`);
    return { plan: this.plan, rawOutput: JSON.stringify(this.plan) };
  }
}

describe("orchestrator", () => {
  it("debates, synthesizes, ratifies, and waits for human approval", async () => {
    const cwd = await mkdtemp(path.join(os.tmpdir(), "planrelay-"));
    const session = newSession("Add safe caching", cwd, 2);
    const file = sessionPath(cwd, session.id);
    await saveSession(cwd, session);
    const plan: FinalPlan = {
      summary: "Add caching behind the existing interface.",
      assumptions: [],
      steps: ["Add adapter", "Test invalidation"],
      filesLikelyAffected: ["src/cache.ts"],
      tests: ["Cache unit tests"],
      risks: ["Stale data"],
      rollback: ["Disable adapter"],
      unresolvedQuestions: []
    };
    const cursor = new FakeAgent("cursor", [
      response("propose", "Cursor proposes the existing interface."),
      response("consensus", "Cursor accepts the revised plan."),
      response("consensus", "Cursor ratifies the final plan.")
    ]);
    const claude = new FakeAgent(
      "claude",
      [response("propose", "Claude proposes explicit invalidation."), response("consensus", "Claude accepts the revised plan.")],
      plan
    );

    const result = await orchestrate({
      cwd,
      session,
      sessionFile: file,
      config: { ...structuredClone(defaultConfig), maxRounds: 2 },
      agents: [cursor, claude]
    });

    expect(result.status).toBe("AWAITING_USER_APPROVAL");
    expect(result.finalPlan).toEqual(plan);
    expect(result.turns).toHaveLength(5);
    expect((await loadSession(file)).status).toBe("AWAITING_USER_APPROVAL");
  });

  it("stops for the human when an agent asks a material question", async () => {
    const cwd = await mkdtemp(path.join(os.tmpdir(), "planrelay-"));
    const session = newSession("Change storage", cwd, 2);
    const file = sessionPath(cwd, session.id);
    await saveSession(cwd, session);
    const blocked = response("blocked", "Storage choice needs the human.");
    blocked.questionsForHuman = ["Must existing data be migrated?"];
    const cursor = new FakeAgent("cursor", [response("propose", "Use SQLite."), blocked]);
    const claude = new FakeAgent("claude", [response("propose", "Use Postgres."), response("revise", "Clarify migration." )]);

    const result = await orchestrate({
      cwd,
      session,
      sessionFile: file,
      config: { ...structuredClone(defaultConfig), maxRounds: 2 },
      agents: [cursor, claude]
    });

    expect(result.status).toBe("NEEDS_HUMAN_DECISION");
    expect(result.finalPlan).toBeUndefined();
  });
});
