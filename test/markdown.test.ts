import { describe, expect, it } from "vitest";
import { parseSession, renderSession } from "../src/markdown.js";
import { newSession } from "../src/session.js";

describe("session Markdown", () => {
  it("is readable and round-trips its hidden state", () => {
    const session = newSession("Add offline caching", "/work/app", 3, new Date("2026-07-14T20:00:00.000Z"));
    session.turns.push({
      agent: "cursor",
      round: 1,
      phase: "proposal",
      createdAt: "2026-07-14T20:01:00.000Z",
      response: {
        summary: "Use the existing cache layer.",
        analysis: "The repository already has a cache interface.",
        proposedPlan: ["Extend the interface"],
        agreements: [],
        concerns: ["Invalidation"],
        questionsForHuman: [],
        verdict: "propose",
        confidence: 0.8
      }
    });
    const markdown = renderSession(session);
    expect(markdown).toContain("# Agent Conversation");
    expect(markdown).toContain("**TL;DR:** Use the existing cache layer.");
    expect(parseSession(markdown)).toEqual(session);
  });
});
