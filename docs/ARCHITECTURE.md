# Architecture

## Design goals

PlanRelay is built around four invariants:

1. Initial proposals are independent.
2. The full human-readable state lives in one Markdown session file.
3. No implementation happens before explicit human approval.
4. Agent-specific CLI behavior is isolated behind adapters.

## Flow

```mermaid
flowchart TD
    U["User task"] --> I["Independent proposals"]
    I --> D["Shared Markdown debate"]
    D --> Q{"Blocked or human question?"}
    Q -- Yes --> H["Human decision"]
    Q -- No --> C{"Both report consensus?"}
    C -- No --> D
    C -- Limit reached --> H
    C -- Yes --> S["Chair synthesis"]
    S --> R["Other-agent ratification"]
    R --> A["Await human approval"]
```

## Modules

| Module | Responsibility |
| --- | --- |
| `src/agents/*` | Translate PlanRelay calls into safe Cursor and Claude CLI invocations. |
| `src/protocol.ts` | Validate structured agent responses and final plans. |
| `src/prompts.ts` | Define the proposal, debate, synthesis, and ratification contracts. |
| `src/orchestrator.ts` | Own the state machine, parallel proposal/debate calls, and stop conditions. |
| `src/markdown.ts` | Render the human transcript and recover embedded session state. |
| `src/session.ts` | Create, atomically save, resolve, and list session files. |
| `src/git-guard.ts` | Detect unexpected Git working-tree changes during planning. |
| `src/cli.ts` | Expose commands and concise terminal progress. |

## One-file session format

Every meeting is stored at `.planrelay/sessions/<id>.md`. The visible portion is designed for humans and GitHub rendering. A JSON state object is embedded in a hidden HTML comment at the end so the CLI can load the exact status without a database or sidecar file.

Writes use a temporary file followed by an atomic rename. Raw CLI outputs are retained in hidden state for debugging, while only normalized responses appear in the visible transcript.

## Agent response protocol

Agents return a JSON payload between explicit sentinel tags. Zod validates the payload before it is accepted. A response includes:

- Human TL;DR
- Repository-grounded analysis
- Ordered proposed plan
- Agreements and concerns
- Human questions
- Verdict and confidence

Malformed output fails the session instead of being silently interpreted.

## State transitions

```text
PLANNING
  -> NEEDS_HUMAN_DECISION
  -> CONSENSUS_REACHED
       -> AWAITING_USER_APPROVAL
       -> NEEDS_HUMAN_DECISION

AWAITING_USER_APPROVAL -> APPROVED
Any active state -> FAILED
```

## Adding another provider

Implement `AgentRunner`, add its configuration schema, and decide which two agents participate in the state machine. Provider adapters should own only invocation and output extraction; debate policy belongs in the orchestrator.

Provider changes must include:

- A read-only or plan-mode invocation
- A deterministic structured-output path
- Availability diagnostics
- Protocol and orchestration tests
- Documentation of provider-specific safety limitations
