export const AGENT_IDS = ["cursor", "claude"] as const;

export type AgentId = (typeof AGENT_IDS)[number];
export type SessionStatus =
  | "PLANNING"
  | "CONSENSUS_REACHED"
  | "NEEDS_HUMAN_DECISION"
  | "AWAITING_USER_APPROVAL"
  | "APPROVED"
  | "FAILED";

export interface AgentConfig {
  command: string;
  model?: string;
  extraArgs: string[];
}

export interface PlanRelayConfig {
  version: 1;
  maxRounds: number;
  timeoutMs: number;
  maxOutputCharacters: number;
  chair: AgentId;
  agents: Record<AgentId, AgentConfig>;
}

export type AgentVerdict = "propose" | "revise" | "consensus" | "blocked";

export interface AgentResponse {
  summary: string;
  analysis: string;
  proposedPlan: string[];
  agreements: string[];
  concerns: string[];
  questionsForHuman: string[];
  verdict: AgentVerdict;
  confidence: number;
}

export interface Turn {
  agent: AgentId;
  round: number;
  phase: "proposal" | "debate" | "synthesis" | "ratification";
  response: AgentResponse;
  rawOutput?: string;
  createdAt: string;
}

export interface FinalPlan {
  summary: string;
  assumptions: string[];
  steps: string[];
  filesLikelyAffected: string[];
  tests: string[];
  risks: string[];
  rollback: string[];
  unresolvedQuestions: string[];
}

export interface SessionData {
  id: string;
  task: string;
  repository: string;
  createdAt: string;
  updatedAt: string;
  status: SessionStatus;
  maxRounds: number;
  turns: Turn[];
  finalPlan?: FinalPlan;
  ratifiedBy?: AgentId;
  approval?: {
    approvedAt: string;
    approvedBy: string;
  };
  warnings: string[];
}

export interface RunContext {
  cwd: string;
  sessionFile: string;
  phase: Turn["phase"];
  round: number;
  timeoutMs: number;
  maxOutputCharacters: number;
}

export interface AgentRunner {
  readonly id: AgentId;
  checkAvailability(cwd: string): Promise<{ ok: boolean; detail: string }>;
  run(prompt: string, context: RunContext): Promise<{ response: AgentResponse; rawOutput: string }>;
  runFinalPlan(prompt: string, context: RunContext): Promise<{ plan: FinalPlan; rawOutput: string }>;
}
