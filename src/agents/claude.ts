import { CliAgent } from "./base.js";

export class ClaudeAgent extends CliAgent {
  readonly id = "claude" as const;

  protected planningArgs(prompt: string): string[] {
    const args = [
      "-p",
      "--permission-mode",
      "plan",
      "--output-format",
      "json",
      "--tools",
      "Read,Glob,Grep",
      "--disallowedTools",
      "Edit,Write,NotebookEdit"
    ];
    if (this.config.model) args.push("--model", this.config.model);
    args.push(...this.config.extraArgs);
    args.push(prompt);
    return args;
  }
}
