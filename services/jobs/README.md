# PFORGE Offline Assessment Job Service

This local-development service accepts signed handoffs for Supabase-approved jobs and runs bounded offline processing over user-supplied artifacts. It supports source-pattern review, SARIF normalization, report generation, and an integrated eight-domain offline artifact-review job. It does not scan targets, make external network requests, execute submitted code, or invoke shell commands; its only network calls are the fixed loopback handoff and result callback.

## Local setup

From the repository root:

    py -m venv .venv
    .venv\Scripts\Activate.ps1
    py -m pip install -r services/jobs/requirements.txt

Use one local SQLite database for the API and worker:

    $env:PFORGE_JOBS_DB = "services/jobs/pforge_jobs.sqlite3"
    $env:PFORGE_REPLAY_DB = "services/jobs/pforge_replay.sqlite3"

Generate a local-only random HMAC key (64 hexadecimal characters or more) and configure the same value in both processes. Do not commit it:

    $key = py -c "import secrets; print(secrets.token_hex(32))"
    $env:PFORGE_SERVICE_HMAC_KEY = $key
    $env:PFORGE_SERVICE_HMAC_KEY_ID = "local-dev"
    $env:PFORGE_SERVICE_HMAC_KEYS = '{"local-dev":"' + $key + '"}'
    $env:PFORGE_JOB_SERVICE_URL = "http://127.0.0.1:8010"
    $env:PFORGE_RESULT_CALLBACK_URL = "http://127.0.0.1:3000/api/internal/assessment-jobs/result"

Configure the same HMAC key ID and hex key in the Next.js server environment, plus `SUPABASE_SERVICE_ROLE_KEY` as a server-only secret. Never prefix the service-role key with `NEXT_PUBLIC_`, put it in browser code, or commit it. The callback uses that key only to invoke the narrowly scoped `record_assessment_job_result` RPC. Apply migrations `202612240005_assessment_job_result_callback.sql` and `202612240007_project_assessment_results_to_findings.sql` in order before enabling result callbacks that should create finding/evidence records. Migration 005 establishes the service-role-only callback; migration 007 replaces its function with the idempotent result projection. Apply the preceding assessment-job migrations first.

Start the API in one terminal:

    py -m uvicorn services.jobs.api:app --host 127.0.0.1 --port 8010

Start the worker in a second terminal:

    $env:PFORGE_JOBS_DB = "services/jobs/pforge_jobs.sqlite3"
    py -m services.jobs.worker --database $env:PFORGE_JOBS_DB

The worker polls the local database and claims queued jobs atomically. Use Ctrl+C to stop it. For a one-shot worker invocation:

    py -m services.jobs.worker --database $env:PFORGE_JOBS_DB --once

Configure the same server-only values in the Next.js development server environment. Restart Next.js after changing environment variables. The Next.js dispatch route defaults to 127.0.0.1:8010 and rejects non-loopback service URLs.

## Supported module input

The Pentests job queue accepts a JSON object (maximum 64 KiB):

- `document_review`: `{"source_text":"...","language":"python"}`. Runs simple offline heuristics for potentially hardcoded secrets, dynamic code execution, shell execution flags, and disabled TLS verification. Results are heuristic review signals, not proof of vulnerabilities.
- `sarif_import`: `{"sarif":{"version":"2.1.0","runs":[]}}` or a SARIF JSON string. Normalizes up to 500 supplied results and marks them unverified.
- `report_generation`: `{"title":"Assessment","findings":[]}`. Generates Markdown from supplied records and explicitly records that findings have not been independently validated.
- `domain_review`: `{"engine_id":"web","artifact":{"headers":{}}}`. Dispatches to one of the eight bounded offline analyzers (`web`, `api`, `network`, `cloud`, `source`, `dependency`, `container`, `infrastructure`). Supply the artifact shape documented in `domain_analysis.py`; all findings remain heuristic and unvalidated.

### Eight-domain artifact payload examples

All examples are supplied as the `artifact` value inside a `domain_review` job. They are parsed offline.

```json
{"engine_id":"web","artifact":{"headers":{"strict-transport-security":"max-age=31536000","content-security-policy":"default-src 'self'"},"content":""}}
{"engine_id":"api","artifact":{"format":"openapi_json","content":"{\"openapi\":\"3.1.0\",\"paths\":{}}"}}
{"engine_id":"network","artifact":{"content":{"rules":[{"source":"0.0.0.0/0","action":"allow","direction":"inbound"}],"services":[{"name":"ssh","port":22,"public":true}]}}}
{"engine_id":"cloud","artifact":{"content":{"Statement":[{"Effect":"Allow","Action":"*","Resource":"*","Principal":"*"}]}}}
{"engine_id":"source","artifact":{"content":"requests.get(url, verify=False)\npickle.loads(payload)"}}
{"engine_id":"dependency","artifact":{"format":"package_json","content":{"dependencies":{"example-package":"^1.2.0"}}}}
{"engine_id":"container","artifact":{"content":"FROM alpine:latest\nUSER root"}}
{"engine_id":"infrastructure","artifact":{"content":"publicly_accessible = true\nforce_destroy = true"}}
```

The API and worker enforce a 64 KiB job-input limit. The analyzers enforce their own 256 KiB artifact limit and cap returned findings. These examples demonstrate parser inputs, not complete coverage of each ecosystem's security rules.

## Target registry and authorization scope foundation

The new `services/jobs/target_scope.py` module adds local-only primitives for registering web/API origins, individual network IPs, cloud resource identifiers, and repository identifiers. It canonicalizes identifiers, binds authorization records to one workspace, engagement, and asset, requires a distinct approver, checks the recorded validity window, and enforces exact-host or explicitly approved subdomain scope and ports. It performs no DNS resolution or target contact. Its approval record is an auditable user/workspace assertion, not independent proof of ownership or legal permission. These primitives are not yet persisted in Supabase or connected to job dispatch; that integration is a separate next step.

## Eight domain analysis modules

The separate `services/jobs/domain_analysis.py` module now provides bounded, offline analyzers for all eight registered domains:

- `analyze_web`: reviews caller-supplied HTTP security-header reports and server/proxy configuration text.
- `analyze_api`: reviews supplied OpenAPI JSON or schema text for declared security and transport configuration.
- `analyze_network`: reviews supplied firewall-rule exports and service inventories for broad inbound access and selected legacy or management services.
- `analyze_cloud`: reviews supplied IAM policy JSON for wildcard actions, resources, and principals.
- `analyze_source`: runs bounded source-pattern heuristics for credential-like literals, dynamic evaluation, disabled TLS verification, shell execution flags, unsafe deserialization, weak hashes, and possible dynamic SQL.
- `analyze_dependency`: inventories package manifests, npm lockfile package records, CycloneDX components, and SPDX package records, and flags missing or loose version declarations; it does not query vulnerability databases or claim CVE coverage.
- `analyze_container`: reviews supplied Dockerfile/configuration text for root execution, missing USER declarations, privileged mode, mutable latest tags, and credential-like literals.
- `analyze_infrastructure`: reviews supplied infrastructure/Kubernetes text for public exposure, privileged workloads, host networking, broad CIDRs, force-destroy settings, public-read declarations, and service-account token mounts.

The authenticated Pentests job queue now exposes a domain selector and wraps the selected engine plus supplied artifact in the `domain_review` job contract. Call `analyze_domain(engine_id, {"content": ...})` or the domain-specific function directly. API and cloud analyzers expect JSON content; network accepts a JSON object containing a `rules` array. The web analyzer accepts `{"artifact":{"headers":{...},"content":"..."}}`. Inputs are capped at 256 KiB and results are capped at 200 findings. Every finding is marked heuristic and unvalidated.

These are initial artifact-review modules, not complete SAST/SCA/CSPM/container scanners and not live assessment engines. They do not fetch URLs, connect to IPs or cloud accounts, install packages, pull images, execute source, or modify infrastructure. The eight-domain analyzer is now wired into the Python job module and the authenticated Next.js submission/dispatch contracts through the `domain_review` job type. A forward-only migration extends the database job-type allowlist. The migration must still be applied to the Supabase project, and the updated GitHub branch must pass CI before this integration can be considered verified end to end.

## Approval and authenticated handoff

1. A user submits a job through the authenticated Next.js route. Supabase RLS checks workspace membership and engagement ownership.
2. An eligible workspace owner/admin approves it through the database approval function. Submitters cannot approve their own jobs.
3. The Next.js dispatch route re-reads the job through the user's session-bound Supabase client and verifies that the database says `approval_status=approved` and `status=queued`.
4. Next.js signs the exact JSON envelope with HMAC-SHA-256. The Python API verifies the signature, freshness, key ID, and one-time request ID before accepting it.
5. The Python worker processes only the four allowlisted offline modules and records the result in its local SQLite store.
6. The worker signs the terminal result and posts it to the fixed local Next.js callback. Next.js verifies the HMAC and calls the service-role-only Supabase RPC, which enforces approved-job state and one-time request IDs.

The HMAC key must remain server-side. The browser never receives it. Replay tracking is SQLite-backed for local development only. The Python API rejects non-loopback clients and recognizable production runtimes. This is a local integration, not a production deployment.

## Important current limitations

- The Python worker's job/result store is local SQLite. When the fixed local callback is configured, it sends a signed terminal result to the Next.js route, which invokes the restricted Supabase RPC. If the callback is unavailable, the local result remains stored and the worker prints a warning; it does not retry automatically.
- The API, worker, and Next.js development server must run on the same development machine. The callback currently requires Next.js on 127.0.0.1:3000 and the API/worker must share the same SQLite database path.
- The result callback requires migration 005 and server-only `SUPABASE_SERVICE_ROLE_KEY` plus HMAC environment variables. It has not been applied or configured in your Supabase project by this GitHub change.
- Do not expose the Python service through a reverse proxy or public network.
- There is no live target scanning, network probing, exploitation, arbitrary URL fetching, code execution, subprocess use, or command execution.
- Static source review is deliberately heuristic and does not replace a dedicated SAST engine or human verification.
- The SQL migration tests are contract checks, not a substitute for applying migrations to a disposable PostgreSQL instance and testing RLS.

## Tests

From the repository root:

    py -m unittest discover -s services/jobs -p "test_*.py" -v

The suite covers lifecycle transitions, SQLite persistence, append-only events, HMAC validation/replay protection, offline module behavior, and worker queue behavior.
