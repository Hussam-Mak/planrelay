import { CliAgent } from "./base.js";

export class CursorAgent extends CliAgent {
  readonly id = "cursor" as const;

  protected planningArgs(prompt: string): string[] {
    const args = ["-p", "--mode", "plan", "--output-format", "json"];
    if (this.config.model) args.push("--model", this.config.model);
    args.push(...this.config.extraArgs);
    args.push(prompt);
    return args;
  }
}
