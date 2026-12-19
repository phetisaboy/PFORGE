# PFORGE autonomous assessment foundation

This document describes the first independent implementation layer for PFORGE's security-assessment workflow. It is original PFORGE code and does not copy Strix source code or proprietary assets.

## Implemented API foundations

### Static source review

`POST /api/pentest-agent/source-review`

Requires a verified Supabase user and workspace membership with owner, admin, or member role.

The endpoint performs bounded, deterministic pattern analysis over user-supplied source text. Request bodies are consumed as a stream and stopped at the byte limit. It does not clone repositories, execute source code, install dependencies, contact external systems, or interact with a target. It reports heuristic observations as `needs_review` and `verified: false`.

Limits: 1 MB request body, 25 files, 100 KB per file, 500 KB combined source, 500 findings maximum, and 20 occurrences per rule per file.

Initial rules identify possible dynamic code evaluation, unsafe HTML sinks, SQL string construction, disabled TLS verification, weak hash use, wildcard cross-origin policy, embedded private-key material, and hard-coded credential-like assignments. These are review signals, not proof of exploitable vulnerabilities; false positives and false negatives are expected.

### SARIF 2.1.0 preview

`POST /api/pentest-agent/sarif-import`

Requires a verified Supabase user and workspace membership with owner, admin, or member role.

The endpoint validates SARIF 2.1.0, enforces its byte limit while streaming the request body, and normalizes scanner results into PFORGE finding-shaped records. Where SARIF supplies the numeric `security-severity` property, the preview uses it before falling back to the SARIF result level. It does not persist findings. Imported results are unverified and require human review before being saved through the existing findings workflow.

Limits: 2 MB request body, 20 runs, 5,000 rules per run, and 1,000 normalized results.

## Security and trust model

- Both endpoints require verified authentication and workspace membership.
- Neither endpoint executes user-supplied code or scanner commands.
- Neither endpoint contacts assessment targets or follows URLs from imported data.
- User source and SARIF content are untrusted input.
- Scanner severity is mapped conservatively and is not proof of a vulnerability.
- Findings remain unverified until separately reviewed and validated.
- Preview findings are not automatically persisted.
- Each successful preview writes a metadata-only row to `assessment_review_events`. The event contains workspace, actor, event type, bounded input/result counts, and engine version; it does not store source text, SARIF content, secrets, or target details.
- If the audit event cannot be written, the endpoint fails closed with HTTP 503.
- The audit table is append-only for authenticated clients. Owners/admins can read events; workspace editors can append their own events. Clients receive no update/delete privileges.

## UI and CI coverage

- The Pentest Workspace supports pasted source, multi-file selection/upload, SARIF preview, and explicit per-finding saves.
- Uploaded files can be reviewed without requiring text in the paste box.
- CI smoke tests assert that both new review APIs reject unauthenticated requests.
- CI runs a registry-backed `npm audit` and uploads a 14-day JSON report containing the query timestamp, registry, dependency counts, advisory severity, affected ranges, and available-fix metadata. High and critical advisories fail the job. This is a time-of-run audit, not a permanently pinned advisory snapshot.
- SARIF severity normalization honors numeric `security-severity` when present, then falls back to the SARIF result level.
- Request-size enforcement reads streams incrementally and stops when the byte budget is exceeded.

## Database setup

Apply `supabase/migrations/202612190014_assessment_review_events.sql` after migrations 001–013 in the documented order in `SUPABASE_SETUP.md`. The migration is required before either preview endpoint can succeed because audit-event insertion is mandatory. The endpoints return HTTP 503 when the audit table is unavailable.

The migration creates a metadata-only append-only audit stream for source-review and SARIF-import previews. It stores no source, scanner content, secrets, or target details.

## Remaining work before this foundation is complete

- Add authenticated regression tests for workspace members who are allowed and users who are denied access, including cross-workspace isolation.
- Test malformed JSON, invalid workspace identifiers, per-file and combined source limits, request-byte limits, SARIF shape validation, run/rule/result limits, severity mapping, and false-positive handling.
- Exercise the UI workflows with an authenticated test account and verify explicit finding saves.
- Verify the full documented migration sequence in the actual PFORGE Supabase project, including audit-event insertion, admin-only reads, and denied update/delete attempts.
- Expand dependency analysis to CycloneDX/SPDX and add a reproducible pinned advisory snapshot only if offline historical comparisons are required.
- Add local-only configuration review for explicitly supported files. Any future remote checks must require an allowlisted scope, explicit approval, and strict request budgets; no arbitrary URL probing.

## Validation status

The latest CI run passed dependency-audit reporter self-test, registry-backed npm audit, ESLint, production build, and unauthenticated API/workspace smoke tests. CodeQL analysis passed for the same commit. These checks do not replace authenticated multi-workspace regression tests or live Supabase verification.

## Capability boundary

This foundation is not a live penetration-testing engine. It does not implement autonomous exploitation, credential attacks, persistence, lateral movement, or post-exploitation. It establishes authenticated, bounded source review and scanner-result ingestion as independent building blocks for a larger authorized assessment platform.
