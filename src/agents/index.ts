import { ClaudeAgent } from "./claude.js";
import { CursorAgent } from "./cursor.js";
import type { AgentRunner, PlanRelayConfig } from "../types.js";

export function createAgents(config: PlanRelayConfig): AgentRunner[] {
  return [new CursorAgent(config.agents.cursor), new ClaudeAgent(config.agents.claude)];
}
