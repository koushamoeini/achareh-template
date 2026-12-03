---
name: clean-coding
description: Refactor marketplace code without changing behavior or UI. Use when porting a workflow between stacks or reviewing module boundaries and API contracts.
---

# Clean coding for the marketplace

Trace the UI entry point, API, authorization, tables, and tests before moving code. Identify the observable behaviors that must survive, especially privacy, money, and state transitions.

- Keep Next route files responsible for routing, rendering and metadata. Centralize frontend API configuration and reuse the existing React screens and styles.
- Keep Django HTTP handlers responsible for translating requests and responses. Put reusable business rules in the owning domain app. Enforce concurrency rules with database constraints and transactions.
- Port one workflow end to end. Preserve IDs, validation, status codes, response fields, indexing rules, and the same visible result. Compare both implementations with the same fixtures before moving traffic.
- Prefer straightforward names and direct dependencies. Extract code when it clarifies a boundary or removes real duplication. Avoid layers that only forward arguments and unrelated formatting changes.
- Check callers and the live rollback path before retiring a route or storage engine. Account for session compatibility, encrypted documents, and wallet history before replacing legacy storage.
