import { describe, expect, it } from "vitest";
import { parseAgentResponse, parseFinalPlan, unwrapCliOutput } from "../src/protocol.js";

describe("agent protocol", () => {
  it("unwraps a CLI JSON envelope and parses a response", () => {
    const response = {
      summary: "Use the existing repository boundary.",
      analysis: "src/service.ts already owns this behavior.",
      proposedPlan: ["Update the service"],
      agreements: [],
      concerns: ["Preserve retries"],
      questionsForHuman: [],
      verdict: "revise",
      confidence: 0.82
    };
    const content = `Reasoning\n<PLANRELAY_JSON>${JSON.stringify(response)}</PLANRELAY_JSON>`;
    const envelope = JSON.stringify({ result: content, duration_ms: 12 });
    expect(parseAgentResponse(envelope)).toEqual(response);
  });

  it("keeps plain text untouched", () => {
    expect(unwrapCliOutput("plain output")).toBe("plain output");
  });

  it("parses the final plan contract", () => {
    const plan = {
      summary: "Add a cache safely.",
      assumptions: ["Existing storage remains authoritative"],
      steps: ["Add cache adapter", "Add invalidation"],
      filesLikelyAffected: ["src/cache.ts"],
      tests: ["Unit-test expiration"],
      risks: ["Stale reads"],
      rollback: ["Disable the adapter"],
      unresolvedQuestions: []
    };
    expect(parseFinalPlan(`<PLANRELAY_FINAL>${JSON.stringify(plan)}</PLANRELAY_FINAL>`)).toEqual(plan);
  });
});
