export class PlanRelayError extends Error {
  constructor(
    message: string,
    readonly code: string,
    override readonly cause?: unknown
  ) {
    super(message);
    this.name = "PlanRelayError";
  }
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
