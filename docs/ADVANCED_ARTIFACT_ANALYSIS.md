# PFORGE advanced artifact analysis

This document describes the advanced offline analysis now available in the job service.

## Python AST review

The `document_review` module uses Python's standard-library AST parser when
`language` is `python` or `py`. It identifies selected structural patterns
without executing the submitted source: dynamic evaluation, pickle loading,
subprocess shell mode, TLS verification disabled in Requests calls, dynamic SQL
expressions, credential-like string assignments, and functions without
docstrings. Results are review signals, not proof of a vulnerability. Syntax
errors are reported without executing the file.

## OSV advisory matching

The `domain_review` dependency engine accepts an offline OSV export alongside
an explicit package inventory:

```json
{
  "engine_id": "dependency",
  "artifact": {
    "packages": [
      {"ecosystem": "PyPI", "name": "example", "version": "1.2.3"}
    ],
    "osv_advisories": [
      {
        "id": "GHSA-example",
        "aliases": ["CVE-2099-0001"],
        "affected": [{
          "package": {"ecosystem": "PyPI", "name": "example"},
          "versions": ["1.2.3"]
        }]
      }
    ]
  }
}
```

The current matcher confirms exact-version entries in OSV `affected[].versions`.
It does not yet fully evaluate OSV range events, ecosystem-specific version
ordering, or infer versions from arbitrary lockfiles. The advisory JSON must be
obtained and freshness-checked by the operator; this service does not silently
fetch feeds. Findings preserve advisory IDs and aliases and remain unvalidated.

## Integration boundary

Existing authenticated findings and evidence routes remain the persistence
surface. The signed job callback persists job result metadata, not a complete
transaction that automatically creates finding and evidence rows for every
finding. A dedicated idempotent result-to-record transaction and end-to-end
database tests are still required before claiming automatic integration.

No live target, cloud account, DNS, IP, TLS endpoint, or network service is
contacted by these artifact analyzers. Cloud and network reviews consume
user-supplied exports. Live read-only connectors require provider-specific
credentials, scope controls, secure secret storage, integration tests, and
operator configuration; they are not delivered by this artifact-analysis
module.
