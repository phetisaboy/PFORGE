import "server-only";
import { isIP } from "node:net";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export type ScopeRequest = {
  asset_id: string;
  window?: { starts_at?: string; ends_at?: string };
  max_requests?: number;
  requests_per_second?: number;
};

export type ValidatedScope = {
  asset_id: string;
  asset_type: string;
  host: string;
  allowed_ports: number[];
  window: { starts_at?: string; ends_at?: string };
  max_requests: number;
  requests_per_second: number;
};

export class ScopeValidationError extends Error {
  constructor(readonly code: string) { super(code); }
}

function privateLabAddress(host: string): boolean {
  const version = isIP(host);
  if (version === 4) {
    const octets = host.split(".").map(Number);
    const [a, b] = octets;
    return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168) || (a === 169 && b === 254);
  }
  if (version === 6) {
    const value = host.toLowerCase();
    return value === "::1" || value.startsWith("fc") || value.startsWith("fd")
      || value.startsWith("fe8") || value.startsWith("fe9")
      || value.startsWith("fea") || value.startsWith("feb");
  }
  return false;
}

function publicNetworkAddress(host: string): boolean {
  const version = isIP(host);
  if (version === 4) {
    const [a, b, c] = host.split(".").map(Number);
    if (privateLabAddress(host)) return false;
    if (a === 0 || a >= 224 || (a === 100 && b >= 64 && b <= 127)
        || (a === 192 && b === 0 && c === 0)
        || (a === 192 && b === 0 && c === 2)
        || (a === 198 && (b === 18 || b === 19))
        || (a === 198 && b === 51 && c === 100)
        || (a === 203 && b === 0 && c === 113)) return false;
    return true;
  }
  if (version === 6) {
    const value = host.toLowerCase();
    return (value.startsWith("2") || value.startsWith("3"))
      && !value.startsWith("2001:db8") && !value.startsWith("::ffff:");
  }
  return false;
}

function validDomain(host: string): boolean {
  const labels = host.split(".");
  return host.length <= 253 && labels.length >= 2
    && labels.every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label))
    && /^[a-z]{2,63}$/i.test(labels[labels.length - 1])
    && host.toLowerCase() !== "localhost"
    && !host.toLowerCase().endsWith(".localhost");
}

function validInstant(value: unknown): string {
  if (typeof value !== "string"
      || !(value.endsWith("Z") || /[+-][0-9]{2}:[0-9]{2}$/.test(value))
      || !Number.isFinite(Date.parse(value))) {
    throw new ScopeValidationError("WINDOW_INVALID");
  }
  return new Date(value).toISOString();
}

export async function resolveAndValidateScope(
  workspaceId: string,
  input: unknown,
): Promise<ValidatedScope> {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ScopeValidationError("SCOPE_REQUIRED");
  }
  const scope = input as Record<string, unknown>;
  const allowedKeys = new Set(["asset_id", "window", "max_requests", "requests_per_second"]);
  if (Object.keys(scope).some((key) => !allowedKeys.has(key))) {
    throw new ScopeValidationError("SCOPE_FIELDS_INVALID");
  }
  if (typeof scope.asset_id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(scope.asset_id)) {
    throw new ScopeValidationError("SCOPE_REQUIRED");
  }

  const service = createServiceRoleClient();
  const { data: asset, error: assetError } = await service
    .from("assets")
    .select("id, workspace_id, asset_type, identifier, allowed_ports")
    .eq("id", scope.asset_id)
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (assetError) throw new ScopeValidationError("ASSET_LOOKUP_FAILED");
  if (!asset) throw new ScopeValidationError("OUT_OF_SCOPE_ASSET_TYPE");

  const type = asset.asset_type as string;
  const host = asset.identifier as string;
  if (!["domain", "network_host", "repository", "cloud_account", "lab"].includes(type)) {
    throw new ScopeValidationError("OUT_OF_SCOPE_ASSET_TYPE");
  }
  if (type === "lab") {
    if (!privateLabAddress(host)) throw new ScopeValidationError("OUT_OF_SCOPE_ASSET_TYPE");
  } else {
    if (isIP(host) !== 0 && privateLabAddress(host)) {
      throw new ScopeValidationError("OUT_OF_SCOPE_ASSET_TYPE");
    }
    if (type === "domain" && !validDomain(host)) {
      throw new ScopeValidationError("OUT_OF_SCOPE_ASSET_TYPE");
    }
    if (type === "network_host" && !publicNetworkAddress(host)) {
      throw new ScopeValidationError("OUT_OF_SCOPE_ASSET_TYPE");
    }
    const { data: auth, error: authError } = await service
      .from("asset_authorizations")
      .select("id, asset_id, workspace_id, method, verified_at, verified_by, authorized_by_letter, expires_at, revoked_at")
      .eq("asset_id", asset.id)
      .eq("workspace_id", workspaceId)
      .is("revoked_at", null)
      .maybeSingle();
    if (authError) throw new ScopeValidationError("AUTHORIZATION_LOOKUP_FAILED");
    if (!auth) throw new ScopeValidationError("AUTHORIZATION_REQUIRED");
    if (auth.workspace_id !== workspaceId || auth.asset_id !== asset.id) {
      throw new ScopeValidationError("AUTHORIZATION_ASSET_MISMATCH");
    }
    if (auth.method === "signed_letter" || auth.authorized_by_letter) {
      throw new ScopeValidationError("AUTHORIZATION_REQUIRES_MANUAL_REVIEW");
    }
    if (auth.revoked_at) throw new ScopeValidationError("AUTHORIZATION_REVOKED");
    if (!["dns_txt", "http_token", "ssh_host_key", "cloud_role", "github_identity"].includes(auth.method)
        || !auth.verified_at || !auth.verified_by) {
      throw new ScopeValidationError("AUTHORIZATION_UNVERIFIED");
    }
    const verifiedAt = Date.parse(auth.verified_at);
    if (!Number.isFinite(verifiedAt) || verifiedAt > Date.now()) {
      throw new ScopeValidationError("AUTHORIZATION_UNVERIFIED");
    }
    if (!auth.expires_at || !Number.isFinite(Date.parse(auth.expires_at)) || Date.parse(auth.expires_at) <= Date.now()) {
      throw new ScopeValidationError("AUTHORIZATION_EXPIRED");
    }
  }

  const ports = Array.isArray(asset.allowed_ports) ? asset.allowed_ports : [];
  if (type !== "network_host" && ports.length > 0) {
    throw new ScopeValidationError("PORT_NOT_ALLOWED");
  }
  if (ports.some((port: unknown) => !Number.isInteger(port) || Number(port) < 1 || Number(port) > 65535)) {
    throw new ScopeValidationError("PORT_NOT_ALLOWED");
  }
  const windowValue = scope.window;
  if (windowValue !== undefined && (!windowValue || typeof windowValue !== "object" || Array.isArray(windowValue))) {
    throw new ScopeValidationError("WINDOW_INVALID");
  }
  const window = (windowValue ?? {}) as Record<string, unknown>;
  if (Object.keys(window).some((key) => !["starts_at", "ends_at"].includes(key))) {
    throw new ScopeValidationError("WINDOW_INVALID");
  }
  const startsAt = window.starts_at === undefined ? undefined : validInstant(window.starts_at);
  const endsAt = window.ends_at === undefined ? undefined : validInstant(window.ends_at);
  const now = Date.now();
  if (startsAt && Date.parse(startsAt) > now) throw new ScopeValidationError("WINDOW_NOT_OPEN");
  if (endsAt && Date.parse(endsAt) <= now) throw new ScopeValidationError("WINDOW_CLOSED");
  if (startsAt && endsAt && Date.parse(startsAt) >= Date.parse(endsAt)) {
    throw new ScopeValidationError("WINDOW_INVALID");
  }

  const maxCap = Number(process.env.PFORGE_MAX_REQUESTS_CAP ?? 100);
  const rateCap = Number(process.env.PFORGE_REQUESTS_PER_SECOND_CAP ?? 2);
  if (!Number.isSafeInteger(maxCap) || maxCap < 1 || !Number.isFinite(rateCap) || rateCap <= 0) {
    throw new ScopeValidationError("SCOPE_CAP_CONFIGURATION_INVALID");
  }
  const bound = (name: string, cap: number) => {
    const value = scope[name];
    if (value === undefined) return cap;
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0
        || (name === "max_requests" && !Number.isSafeInteger(value))) {
      throw new ScopeValidationError("THROTTLE_INVALID");
    }
    return Math.min(value, cap);
  };

  return {
    asset_id: asset.id,
    asset_type: type,
    host,
    allowed_ports: ports as number[],
    window: { ...(startsAt ? { starts_at: startsAt } : {}), ...(endsAt ? { ends_at: endsAt } : {}) },
    max_requests: Math.floor(bound("max_requests", maxCap)),
    requests_per_second: bound("requests_per_second", rateCap),
  };
}
