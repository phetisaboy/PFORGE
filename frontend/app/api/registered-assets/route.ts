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

  try {
    const service = createServiceRoleClient();
    const { data: assets, error: assetsError } = await service
      .from("assets")
      .select("id, workspace_id, asset_type, identifier")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false });
    if (assetsError) throw new Error("ASSET_LOOKUP_FAILED");

    const rows = assets ?? [];
    const nonLabIds = rows.filter((asset) => asset.asset_type !== "lab").map((asset) => asset.id);
    let authorizations: Array<Record<string, unknown>> = [];
    if (nonLabIds.length) {
      const { data, error } = await service
        .from("asset_authorizations")
        .select("asset_id, method, verified_at, verified_by, expires_at, revoked_at, authorized_by_letter")
        .eq("workspace_id", workspaceId)
        .in("asset_id", nonLabIds)
        .is("revoked_at", null);
      if (error) throw new Error("AUTHORIZATION_LOOKUP_FAILED");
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
  } catch {
    return NextResponse.json({ error: "Registered assets could not be loaded." }, { status: 503, headers: PRIVATE_HEADERS });
  }
}
