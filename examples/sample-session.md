# PlanRelay Session: sample-offline-cache

> **Status:** `AWAITING_USER_APPROVAL`<br>
> **Repository:** `mobile-app`

## Task

Add offline caching to the feed without changing the public repository API.

## Live TL;DR

- **cursor R1:** Reuse the existing storage interface and add a cache-backed implementation.
- **claude R1:** The proposal needs explicit invalidation and stale-data behavior.
- **cursor R2:** Added invalidation on writes and a bounded stale-while-revalidate policy.
- **claude R2:** The revised design covers the material risks and preserves the API.
- **cursor R5:** Ratified the final plan after verifying the affected boundaries and tests.

# Final Plan

## Summary

Add a cache-backed feed repository behind the existing interface, with bounded staleness and invalidation on successful writes.

## Implementation steps

1. Add a cache data source that implements the existing feed storage contract.
2. Read fresh cached values immediately and refresh expired values from the network.
3. Invalidate relevant cache keys after successful feed mutations.
4. Preserve current error behavior when neither cached nor network data is available.
5. Add unit tests for fresh, expired, invalidated, offline, and corrupt-cache states.

## Risks and mitigations

- Stale values after a write: invalidate only after the server confirms success.
- Cache corruption: treat decoding failure as a miss and refresh safely.

# Human Approval

Not approved. PlanRelay will not implement this plan automatically.

> This abbreviated example omits the hidden resumable state included in real session files.
