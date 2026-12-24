import { mkdirSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";

const outputPath = resolve(process.cwd(), "artifacts/dependency-audit.json");
const registryResult = spawnSync("npm", ["config", "get", "registry"], { encoding: "utf8" });
const registry = (registryResult.stdout || "").trim() || "unknown";

function summarize(report, generatedAt, registryUrl) {
  const vulnerabilities = report?.vulnerabilities && typeof report.vulnerabilities === "object"
    ? report.vulnerabilities
    : {};
  const entries = Object.entries(vulnerabilities).map(([name, item]) => ({
    name,
    severity: item?.severity || "unknown",
    isDirect: Boolean(item?.isDirect),
    range: item?.range || null,
    fixAvailable: item?.fixAvailable ?? null,
    via: Array.isArray(item?.via)
      ? item.via.map((entry) => typeof entry === "string"
        ? entry
        : { name: entry?.name || null, title: entry?.title || null, url: entry?.url || null, range: entry?.range || null })
      : [],
  }));
  const counts = report?.metadata?.vulnerabilities || {};
  return {
    schemaVersion: 1,
    generatedAt,
    source: "npm audit (configured npm registry; registry advisory data queried at run time)",
    registry: registryUrl,
    auditReportVersion: report?.auditReportVersion ?? null,
    totals: {
      critical: counts.critical || 0,
      high: counts.high || 0,
      moderate: counts.moderate || 0,
      low: counts.low || 0,
      info: counts.info || 0,
      total: counts.total || entries.length,
    },
    dependencies: report?.metadata?.dependencies || null,
    vulnerabilities: entries,
    limitations: [
      "This report covers the dependency tree represented by the installed lockfile and npm registry audit response.",
      "It is not a source-code audit or proof that the application is exploitable.",
      "Advisory availability and accuracy depend on the configured registry and its upstream data.",
    ],
  };
}

if (process.argv.includes("--self-test")) {
  const sample = summarize({
    auditReportVersion: 2,
    metadata: { vulnerabilities: { critical: 1, high: 1, moderate: 0, low: 0, info: 0, total: 2 }, dependencies: { total: 42 } },
    vulnerabilities: {
      alpha: { severity: "critical", isDirect: true, range: "<1.0.0", fixAvailable: true, via: [{ name: "alpha", title: "Sample advisory", url: "https://example.invalid/advisory", range: "<1.0.0" }] },
      beta: { severity: "high", isDirect: false, range: "1.x", fixAvailable: false, via: ["transitive"] },
    },
  }, "2026-01-01T00:00:00.000Z", "https://registry.npmjs.org/");
  if (sample.totals.critical !== 1 || sample.totals.high !== 1 || sample.vulnerabilities.length !== 2) {
    throw new Error("Dependency audit report self-test failed.");
  }
  process.stdout.write("Dependency audit report self-test passed.\n");
  process.exit(0);
}

const audit = spawnSync("npm", ["audit", "--json"], { encoding: "utf8", maxBuffer: 20 * 1024 * 1024 });
let report;
try {
  report = JSON.parse(audit.stdout || "{}");
} catch {
  process.stderr.write(audit.stderr || "npm audit did not return valid JSON.\n");
  process.exit(audit.status || 1);
}

const result = summarize(report, new Date().toISOString(), registry);
mkdirSync(dirname(outputPath), { recursive: true });
writeFileSync(outputPath, JSON.stringify(result, null, 2) + "\n", "utf8");

process.stdout.write(JSON.stringify({
  generatedAt: result.generatedAt,
  registry: result.registry,
  totals: result.totals,
  reportPath: "artifacts/dependency-audit.json",
}, null, 2) + "\n");

if (audit.error) {
  process.stderr.write(audit.error.message + "\n");
  process.exit(1);
}
if (result.totals.critical > 0 || result.totals.high > 0) {
  process.stderr.write("High or critical dependency advisories were found. See the dependency-audit artifact.\n");
  process.exit(1);
}
if (audit.status !== 0 && result.totals.total === 0) {
  process.stderr.write(audit.stderr || "npm audit failed without a vulnerability report.\n");
  process.exit(audit.status || 1);
}
