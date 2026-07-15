# PlanRelay

**Make coding agents agree on a plan before either one changes your code.**

PlanRelay runs Cursor Agent and Claude Code as a two-agent planning meeting. They independently inspect your repository, exchange grounded critiques through one shared Markdown file, resolve disagreements, and produce a final plan for you to approve.

PlanRelay does not implement the plan. The planning process ends at an explicit human approval gate.

## What it looks like

```text
$ planrelay plan "Add offline caching to the feed"

Checking agents
✓ cursor: 2026.x
✓ claude: 2.x

Planning meeting
◆ Running independent proposals
✓ Cursor: Reuse the repository's existing storage boundary...
✓ Claude: Add explicit invalidation and stale-data tests...
◆ Running debate round 1
✓ Cursor: The invalidation concern is valid; revised the plan...
✓ Claude: The revised plan covers the material risks...
◆ claude is synthesizing the final plan
◆ cursor is ratifying the final plan

Result
Status: AWAITING_USER_APPROVAL
Transcript: .planrelay/sessions/2026-...-add-offline-caching.md
```

The session file contains:

- A live TL;DR of every message
- Each agent's analysis, proposal, agreements, concerns, and confidence
- Unresolved questions that need you
- One ordered final implementation plan
- Files likely affected, tests, risks, and rollback steps
- Approval status

See [the sample transcript](examples/sample-session.md).

## Why PlanRelay

Plan mode normally asks one model to review its own assumptions. PlanRelay introduces an independent second opinion and makes disagreements visible before implementation begins.

The first proposal round is parallel and independent. Later rounds let both agents read the same transcript and challenge one another. A final plan is written only after both report consensus, and the non-chair agent must ratify the synthesized plan.

## Requirements

- Node.js 20 or newer
- [Cursor Agent CLI](https://cursor.com/docs/cli/overview), installed and authenticated
- [Claude Code CLI](https://docs.anthropic.com/en/docs/claude-code/overview), installed and authenticated
- A repository you can open from a terminal

### Install the agent CLIs on Windows

In PowerShell:

```powershell
irm 'https://cursor.com/install?win32=true' | iex
irm https://claude.ai/install.ps1 | iex
```

Then authenticate each CLI:

```powershell
agent login
claude auth login
```

The upstream installation instructions may change; use the linked official documentation if either command is outdated.

## Install PlanRelay locally

Until the package is published to npm:

```bash
git clone https://github.com/YOUR_USERNAME/planrelay.git
cd planrelay
npm install
npm run build
npm link
```

Now enter any repository you want to plan in:

```bash
cd ../your-project
planrelay init
planrelay doctor
planrelay plan "Describe the feature or fix"
```

## Commands

```text
planrelay init
  Creates .planrelay.json and local session ignore rules.

planrelay doctor
  Validates configuration and checks both agent CLIs.

planrelay plan "task"
  Starts a read-only planning meeting.

planrelay plan "task" --max-rounds 5
  Overrides the configured debate-round limit.

planrelay sessions
  Lists prior sessions in the repository.

planrelay show [session-id]
  Shows the status, task, transcript path, and final summary.

planrelay approve [session-id] [--by "Your Name"]
  Records explicit approval. It does not run implementation.
```

Without a session ID, `show` and `approve` use the most recent session.

## Configuration

`planrelay init` creates `.planrelay.json`:

```json
{
  "version": 1,
  "maxRounds": 3,
  "timeoutMs": 300000,
  "maxOutputCharacters": 80000,
  "chair": "claude",
  "agents": {
    "cursor": {
      "command": "agent",
      "extraArgs": []
    },
    "claude": {
      "command": "claude",
      "extraArgs": []
    }
  }
}
```

Set `model` inside either agent object to pin a model. Use `command` when a CLI has a custom path or wrapper. `extraArgs` are appended to that agent's invocation.

## Safety model

PlanRelay uses several independent controls:

1. Cursor runs with `--mode plan` and without `--force`, so print mode proposes changes rather than applying them.
2. Claude runs with `--permission-mode plan`; edit/write tools are explicitly denied.
3. Every prompt states that the meeting is read-only and forbids installation, commits, pushes, and destructive commands.
4. PlanRelay hashes every Git-visible tracked and untracked file before and after each agent phase. If an agent changes one, the meeting fails. Files ignored by Git are outside this check.
5. Approval is a separate command and still performs no implementation.

No wrapper can make an external agent perfectly safe. Review the CLI permissions, repository contents, transcript, and `git status`. Do not run agents against untrusted repositories or secrets. Repository content is processed according to Cursor's and Anthropic's own terms and settings.

## How consensus works

1. **Independent proposals:** Cursor and Claude inspect the same repository without seeing each other's initial proposal.
2. **Debate:** Both read the shared file, resolve concerns, and return a structured verdict.
3. **Human stop:** A blocked verdict or a genuine human question stops the meeting.
4. **Consensus:** Both agents must return `consensus` in the same round.
5. **Synthesis:** The configured chair produces the final plan.
6. **Ratification:** The other agent checks the final plan against the repository and transcript.
7. **Approval:** The session becomes `AWAITING_USER_APPROVAL`; only you can mark it approved.

## Development

```bash
npm install
npm run dev -- doctor
npm run check
```

`npm run check` runs linting, strict TypeScript validation, tests, and the production build.

Read [Architecture](docs/ARCHITECTURE.md), [Roadmap](docs/ROADMAP.md), and [Contributing](CONTRIBUTING.md) before making larger changes.

## Current limitations

- The MVP integrates Cursor Agent and Claude Code only.
- It is a CLI rather than a Cursor/VS Code sidebar.
- Consensus is model-reported and strengthened by cross-ratification; it is not a formal proof that two plans are semantically identical.
- Sessions stop for human decisions but do not yet have a `resume` command.
- PlanRelay intentionally does not hand the approved plan to an implementation agent yet.

These constraints keep the first release auditable and safe. See the roadmap for the extension UI, resumable meetings, provider adapters, and optional approved implementation handoff.

## License

[MIT](LICENSE)
