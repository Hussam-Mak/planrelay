# Security Policy

## Reporting a vulnerability

Please do not open a public issue for a vulnerability that could cause command execution, secret disclosure, repository mutation, or approval bypass. Use GitHub's private vulnerability reporting feature for this repository.

Include the affected version, reproduction steps, impact, and any suggested mitigation.

## Trust boundaries

PlanRelay launches third-party coding-agent CLIs in the current repository. Those agents can read repository content and may run permitted shell commands. PlanRelay adds plan-mode flags, tool restrictions, prompt constraints, and Git mutation detection, but it cannot replace operating-system sandboxing or provider security controls.

Do not use PlanRelay in untrusted repositories, with unknown agent wrappers, or where accessible files contain secrets that the selected providers must not process.
