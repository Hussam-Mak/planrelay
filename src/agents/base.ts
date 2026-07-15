import { errorMessage, PlanRelayError } from "../errors.js";
import { parseAgentResponse, parseFinalPlan } from "../protocol.js";
import { runProcess } from "../process.js";
import type { AgentConfig, AgentId, AgentResponse, AgentRunner, FinalPlan, RunContext } from "../types.js";

export abstract class CliAgent implements AgentRunner {
  abstract readonly id: AgentId;

  constructor(protected readonly config: AgentConfig) {}

  protected abstract planningArgs(prompt: string): string[];

  async checkAvailability(cwd: string): Promise<{ ok: boolean; detail: string }> {
    try {
      const result = await runProcess(this.config.command, ["--version"], {
        cwd,
        timeoutMs: 10_000,
        maxOutputCharacters: 5_000
      });
      const detail = (result.stdout || result.stderr).trim().split("\n")[0] ?? "installed";
      return { ok: result.exitCode === 0, detail: detail || `exit ${result.exitCode}` };
    } catch (error) {
      return { ok: false, detail: errorMessage(error) };
    }
  }

  async run(prompt: string, context: RunContext): Promise<{ response: AgentResponse; rawOutput: string }> {
    const rawOutput = await this.invoke(prompt, context);
    try {
      return { response: parseAgentResponse(rawOutput), rawOutput };
    } catch (error) {
      throw new PlanRelayError(`${this.id} returned an invalid structured response: ${errorMessage(error)}`, "INVALID_AGENT_OUTPUT", error);
    }
  }

  async runFinalPlan(prompt: string, context: RunContext): Promise<{ plan: FinalPlan; rawOutput: string }> {
    const rawOutput = await this.invoke(prompt, context);
    try {
      return { plan: parseFinalPlan(rawOutput), rawOutput };
    } catch (error) {
      throw new PlanRelayError(`${this.id} returned an invalid final plan: ${errorMessage(error)}`, "INVALID_AGENT_OUTPUT", error);
    }
  }

  private async invoke(prompt: string, context: RunContext): Promise<string> {
    const args = this.planningArgs(prompt);
    const result = await runProcess(this.config.command, args, {
      cwd: context.cwd,
      timeoutMs: context.timeoutMs,
      maxOutputCharacters: context.maxOutputCharacters
    });
    if (result.exitCode !== 0) {
      throw new PlanRelayError(
        `${this.id} exited with code ${result.exitCode}: ${result.stderr.trim() || "no error output"}`,
        "AGENT_FAILED"
      );
    }
    return result.stdout;
  }
}
