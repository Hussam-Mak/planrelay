import { z } from "zod";
import { PlanRelayError } from "./errors.js";
import type { AgentResponse, FinalPlan } from "./types.js";

const responseSchema = z.object({
  summary: z.string().min(1),
  analysis: z.string().default(""),
  proposedPlan: z.array(z.string()).default([]),
  agreements: z.array(z.string()).default([]),
  concerns: z.array(z.string()).default([]),
  questionsForHuman: z.array(z.string()).default([]),
  verdict: z.enum(["propose", "revise", "consensus", "blocked"]),
  confidence: z.number().min(0).max(1)
});

const finalPlanSchema = z.object({
  summary: z.string().min(1),
  assumptions: z.array(z.string()).default([]),
  steps: z.array(z.string()).min(1),
  filesLikelyAffected: z.array(z.string()).default([]),
  tests: z.array(z.string()).default([]),
  risks: z.array(z.string()).default([]),
  rollback: z.array(z.string()).default([]),
  unresolvedQuestions: z.array(z.string()).default([])
});

const RESPONSE_START = "<PLANRELAY_JSON>";
const RESPONSE_END = "</PLANRELAY_JSON>";
const PLAN_START = "<PLANRELAY_FINAL>";
const PLAN_END = "</PLANRELAY_FINAL>";

function extractBetween(text: string, start: string, end: string): string {
  const startIndex = text.lastIndexOf(start);
  const endIndex = text.indexOf(end, startIndex + start.length);
  if (startIndex < 0 || endIndex < 0) {
    throw new PlanRelayError(`Agent output did not include ${start} ... ${end}`, "INVALID_AGENT_OUTPUT");
  }
  return text.slice(startIndex + start.length, endIndex).trim();
}

export function unwrapCliOutput(output: string): string {
  const trimmed = output.trim();
  if (!trimmed.startsWith("{")) return trimmed;
  try {
    const envelope = JSON.parse(trimmed) as Record<string, unknown>;
    for (const key of ["result", "response", "text", "content"]) {
      if (typeof envelope[key] === "string") return envelope[key];
    }
  } catch {
    // Some CLIs may return plain text beginning with a brace.
  }
  return trimmed;
}

export function parseAgentResponse(output: string): AgentResponse {
  const content = unwrapCliOutput(output);
  const json = JSON.parse(extractBetween(content, RESPONSE_START, RESPONSE_END)) as unknown;
  return responseSchema.parse(json) as AgentResponse;
}

export function parseFinalPlan(output: string): FinalPlan {
  const content = unwrapCliOutput(output);
  const json = JSON.parse(extractBetween(content, PLAN_START, PLAN_END)) as unknown;
  return finalPlanSchema.parse(json) as FinalPlan;
}

export const responseContract = `
Return only a short explanation followed by exactly one machine-readable block:
${RESPONSE_START}
{
  "summary": "Two or three sentence TL;DR for the human",
  "analysis": "Your codebase-grounded reasoning with relevant file paths",
  "proposedPlan": ["Ordered implementation step"],
  "agreements": ["Specific point you agree with"],
  "concerns": ["Remaining technical concern"],
  "questionsForHuman": ["Only decisions that truly require the user"],
  "verdict": "propose | revise | consensus | blocked",
  "confidence": 0.0
}
${RESPONSE_END}
Use verdict "consensus" only when you can endorse the current plan without a material technical concern.
Do not put Markdown fences around the JSON.`.trim();

export const finalPlanContract = `
Return exactly one machine-readable block and nothing after it:
${PLAN_START}
{
  "summary": "Concise outcome",
  "assumptions": ["Assumption"],
  "steps": ["Ordered, concrete implementation step"],
  "filesLikelyAffected": ["path or component"],
  "tests": ["Specific verification"],
  "risks": ["Risk and mitigation"],
  "rollback": ["Rollback action"],
  "unresolvedQuestions": ["Question requiring human choice"]
}
${PLAN_END}
Do not put Markdown fences around the JSON.`.trim();
