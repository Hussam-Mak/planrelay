# Roadmap

## v0.1 — Auditable CLI MVP

- Cursor Agent + Claude Code adapters
- Independent proposals and bounded debate
- One shared Markdown transcript
- TL;DR, concerns, verdicts, and confidence
- Consensus synthesis and cross-ratification
- Explicit approval gate
- Git working-tree mutation detection

## v0.2 — Better human collaboration

- Resume a meeting after answering open questions
- Comment directives in the Markdown file
- Cost, duration, and token summaries where providers expose them
- Configurable debate roles and consensus policies
- Redaction rules for sensitive paths

## v0.3 — Cursor/VS Code extension

- Sidebar with live agent messages
- Expandable TL;DR cards
- Visual disagreement and resolution tracking
- Inline final-plan editing
- Approve/reject controls
- Open transcript and relevant files directly from the plan

## v0.4 — Provider-neutral relay

- Codex and other CLI adapters
- Any two-agent pairing
- Agent Capability Protocol support
- Reusable meeting templates for bugs, refactors, migrations, and feature work

## Later — Approved implementation handoff

- Send only an approved, immutable plan to a selected implementation agent
- Worktree isolation
- Verification agent and plan-to-diff traceability
- Pause on material divergence from the approved plan
- PR summary linking every change back to a plan step

Implementation handoff should remain opt-in and should never weaken the approval boundary.
