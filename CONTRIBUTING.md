# Contributing

Thanks for helping improve PlanRelay.

## Setup

```bash
npm install
npm run check
```

Use Node.js 20 or newer. Keep changes focused, add tests for behavior, and update documentation when commands or safety guarantees change.

## Pull requests

1. Explain the user problem and the chosen design.
2. Include tests for orchestration, parsing, or provider behavior.
3. Run `npm run check`.
4. Call out any change to permissions, subprocess execution, transcript contents, or approval behavior.

Do not weaken read-only planning or make implementation automatic without a separate design discussion.
