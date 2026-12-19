# PFORGE autonomous assessment foundation

This document describes the first independent implementation layer for PFORGE's security-assessment workflow. It is original PFORGE code and does not copy Strix source code or proprietary assets.

## Implemented API foundations

### Static source review

`POST /api/pentest-agent/source-review`

Requires a verified Supabase user and workspace membership with owner, admin, or member role.

Request:

```json
{
  "workspaceId": "workspace-uuid",
  "files": [
    {
      "path": "src/example.ts",
      "content": "source text supplied by the user"
    }
  ]
}
```

The endpoint performs bounded, deterministic pattern analysis over user-supplied source text. Request bodies are consumed as a stream and stopped at the byte limit, rather than fully buffered before the limit is checked. It does not clone repositories, execute source code, install dependencies, contact external systems, or interact with a target. It reports heuristic observations as `needs_review` and `verified: false`.

Limits: 1 MB request body, 25 files, 100 KB per file, 500 KB combined source, 500 findings maximum, and 20 occurrences per rule per file.

Initial rules identify possible dynamic code evaluation, unsafe HTML sinks, SQL string construction, disabled TLS verification, weak hash use, wildcard cross-origin policy, embedded private-key material, and hard-coded credential-like assignments. These are review signals, not proof of exploitable vulnerabilities; false positives and false negatives are expected.

### SARIF 2.1.0 preview

`POST /api/pentest-agent/sarif-import`

Requires a verified Supabase user and workspace membership with owner, admin, or member role.

Request:

```json
{
  "workspaceId": "workspace-uuid",
  "sarif": {
    "version": "2.1.0",
    "runs": []
  }
}
```

The endpoint validates the SARIF version, enforces its byte limit while streaming the request body, and normalizes scanner results into PFORGE finding-shaped records. Where SARIF supplies the `security-severity` numeric property, the preview uses it before falling back to the SARIF result level. It does not persist them. Imported results are unverified and require human review before being saved through the existing findings API.

Limits: 2 MB request body, 20 runs, 5,000 rules per run, and 1,000 normalized results.

## Security and trust model

- Both endpoints require verified authentication and workspace membership.
- Both are read-only with respect to the database.
- Neither endpoint executes user-supplied code or scanner commands.
- Neither endpoint contacts assessment targets or follows URLs from imported data.
- User source and SARIF content are untrusted input.
- Scanner severity is mapped conservatively and is not treated as proof.
- Findings remain unverified until separately reviewed and validated.
- No new database migration or provider credential is required for these preview endpoints.

## Remaining work

- The Pentest Workspace supports pasted source, multi-file selection/upload, SARIF preview, and explicit per-finding saves. Uploaded files can be reviewed without requiring text in the paste box.
- CI smoke tests now assert that both new review APIs reject unauthenticated requests.\n- CI runs `npm audit` against the configured npm registry and uploads a 14-day dependency report artifact with the query timestamp, registry, dependency counts, advisory severity, affected ranges, and available-fix metadata. High and critical advisories fail the job. This is a time-of-run registry audit, not a permanently pinned advisory snapshot.\n- SARIF severity normalization now honors the numeric `security-severity` property when present, then falls back to the SARIF result level.
- Request-size enforcement now reads streams incrementally and stops when the byte budget is exceeded, avoiding an unbounded `request.text()` buffer before validation.
- Expand dependency analysis to CycloneDX/SPDX and add a reproducible, pinned advisory snapshot if offline/reproducible historical comparisons are required; the current npm audit report is registry-backed and timestamped.
- Add local-only configuration review for explicitly supported files. Any future remote checks must require an allowlisted scope, explicit approval, and strict request budgets; no arbitrary URL probing.
- Add authenticated multi-workspace regression tests for allowed and denied memberships, malformed input, byte limits, rule matching, SARIF mapping, and false-positive handling.
- Added `assessment_review_events`, a metadata-only append-only audit stream for source-review and SARIF-import previews. It records workspace, actor, event type, bounded counts and engine version; it never stores source or scanner content. Owners/admins can read events and editors can append them. The existing workspace audit API now combines these events with the existing workspace audit feed. Apply migration `202612190014_assessment_review_events.sql` before using either preview endpoint.
- Verify the full documented migration sequence in the actual PFORGE Supabase project. The review APIs now fail closed with HTTP 503 if their audit event cannot be written, so the new audit migration must be applied before using them.
- Run ESLint, TypeScript/Next.js production build, CodeQL, and authenticated multi-workspace tests before merge or release.

## Capability boundary

This foundation is not a live penetration-testing engine. It does not implement autonomous exploitation, credential attacks, persistence, lateral movement, or post-exploitation. It establishes authenticated, bounded source review and scanner-result ingestion as independent building blocks for a larger authorized assessment platform.
