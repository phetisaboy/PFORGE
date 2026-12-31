import { NextRequest, NextResponse } from "next/server";
import { createClient, getVerifiedUser } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { isUuid } from "@/lib/security-records";

const PRIVATE_HEADERS = { "Cache-Control": "private, no-store" };
const VERIFIED_METHODS = ["dns_txt", "http_token", "ssh_host_key", "cloud_role", "github_identity"];

export async function GET(request: NextRequest) {
  const user = await getVerifiedUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: PRIVATE_HEADERS });

  const workspaceId = request.nextUrl.searchParams.get("workspaceId");
  if (!isUuid(workspaceId)) return NextResponse.json({ error: "A valid workspaceId is required." }, { status: 400, headers: PRIVATE_HEADERS });

  const session = await createClient();
  const { data: membership, error: membershipError } = await session
    .from("workspace_members")
    .select("workspace_id")
    .eq("workspace_id", workspaceId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (membershipError || !membership) {
    return NextResponse.json({ error: "You do not have access to this workspace." }, { status: 403, headers: PRIVATE_HEADERS });
  }

  let lookupStage = "asset lookup";
  try {
    const service = createServiceRoleClient();
    const { data: assets, error: assetsError } = await service
      .from("assets")
      .select("id, workspace_id, asset_type, identifier")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false });
    if (assetsError) {
      console.error("[registered-assets] asset query failed", { code: assetsError.code, message: assetsError.message });
      throw new Error("ASSET_LOOKUP_FAILED");
    }

    const rows = assets ?? [];
    const nonLabIds = rows.filter((asset) => asset.asset_type !== "lab").map((asset) => asset.id);
    let authorizations: Array<Record<string, unknown>> = [];
    if (nonLabIds.length) {
      lookupStage = "authorization lookup";
      const { data, error } = await service
        .from("asset_authorizations")
        .select("asset_id, method, verified_at, verified_by, expires_at, revoked_at, authorized_by_letter")
        .eq("workspace_id", workspaceId)
        .in("asset_id", nonLabIds)
        .is("revoked_at", null);
      if (error) {
        console.error("[registered-assets] authorization query failed", { code: error.code, message: error.message });
        throw new Error("AUTHORIZATION_LOOKUP_FAILED");
      }
      authorizations = (data ?? []) as Array<Record<string, unknown>>;
    }

    const now = Date.now();
    const eligible = rows.filter((asset) => {
      if (asset.asset_type === "lab") return true;
      return authorizations.some((auth) =>
        auth.asset_id === asset.id
        && VERIFIED_METHODS.includes(String(auth.method))
        && typeof auth.verified_at === "string"
        && typeof auth.verified_by === "string"
        && auth.authorized_by_letter !== true
        && auth.revoked_at === null
        && typeof auth.expires_at === "string"
        && Date.parse(auth.verified_at) <= now
        && Date.parse(auth.expires_at) > now
      );
    }).map((asset) => ({
      id: asset.id,
      asset_type: asset.asset_type,
      identifier: asset.identifier,
      label: asset.asset_type.replaceAll("_", " ") + " · " + asset.identifier,
    }));

    return NextResponse.json({ assets: eligible }, { headers: PRIVATE_HEADERS });
  } catch (cause) {
    console.error("[registered-assets] request failed", { stage: lookupStage, error: cause instanceof Error ? cause.message : "Unknown error" });
    return NextResponse.json({ error: "Registered assets could not be loaded." }, { status: 503, headers: PRIVATE_HEADERS });
  }
}

export async function POST(request: NextRequest) {
  const user = await getVerifiedUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: PRIVATE_HEADERS });

  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "A JSON object is required." }, { status: 400, headers: PRIVATE_HEADERS });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "A JSON object is required." }, { status: 400, headers: PRIVATE_HEADERS });
  }
  const input = body as Record<string, unknown>;
  if (Object.keys(input).some((key) => !["workspaceId", "domain"].includes(key))) {
    return NextResponse.json({ error: "Unsupported registration fields." }, { status: 400, headers: PRIVATE_HEADERS });
  }
  const workspaceId = input.workspaceId;
  const domain = typeof input.domain === "string" ? input.domain.trim().toLowerCase().replace(/\.$/, "") : "";
  const labels = domain.split(".");
  const validDomain = domain.length <= 253 && labels.length >= 2
    && labels.every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
    && /^[a-z]{2,63}$/.test(labels[labels.length - 1]);
  if (!isUuid(workspaceId) || !validDomain || domain === "localhost" || domain.endsWith(".localhost")) {
    return NextResponse.json({ error: "A valid public domain and workspaceId are required." }, { status: 400, headers: PRIVATE_HEADERS });
  }

  const session = await createClient();
  const { data: membership, error: membershipError } = await session
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", workspaceId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (membershipError || !membership || !["owner", "admin", "member"].includes(membership.role)) {
    return NextResponse.json({ error: "Workspace editor access is required." }, { status: 403, headers: PRIVATE_HEADERS });
  }

  try {
    const service = createServiceRoleClient();
    const { data: asset, error } = await service
      .from("assets")
      .insert({
        workspace_id: workspaceId,
        asset_type: "domain",
        identifier: domain,
        allowed_ports: [],
        created_by: user.id,
      })
      .select("id, asset_type, identifier")
      .single();
    if (error) {
      if (error.code === "23505") {
        return NextResponse.json({ error: "This domain is already registered in the workspace." }, { status: 409, headers: PRIVATE_HEADERS });
      }
      throw new Error("ASSET_REGISTRATION_FAILED");
    }
    return NextResponse.json({
      asset,
      verification_status: "pending",
      message: "Domain registered. Authorization verification is still required before it can be used for domain review.",
    }, { status: 201, headers: PRIVATE_HEADERS });
  } catch {
    return NextResponse.json({ error: "The domain could not be registered." }, { status: 503, headers: PRIVATE_HEADERS });
  }
}
