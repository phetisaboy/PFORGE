import { NextRequest, NextResponse } from "next/server";
import { createClient, getVerifiedUser } from "@/lib/supabase/server";
import { isUuid } from "@/lib/security-records";

const PRIVATE_HEADERS = { "Cache-Control": "private, no-store" };

export async function GET(request: NextRequest) {
  if (!(await getVerifiedUser())) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: PRIVATE_HEADERS });
  }

  const workspaceId = request.nextUrl.searchParams.get("workspaceId");
  if (!isUuid(workspaceId)) {
    return NextResponse.json({ error: "A valid workspaceId is required." }, { status: 400, headers: PRIVATE_HEADERS });
  }

  const supabase = await createClient();
  const [{ data: balance, error: balanceError }, { data: entries, error: entriesError }] = await Promise.all([
    supabase.rpc("get_workspace_credit_balance", { target_workspace_id: workspaceId }),
    supabase
      .from("credits_ledger")
      .select("id, job_id, kind, credits, note, created_at")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(100),
  ]);

  if (balanceError || entriesError) {
    const denied = balanceError?.code === "42501" || entriesError?.code === "42501";
    return NextResponse.json(
      { error: denied ? "You do not have access to this workspace." : "Credit history could not be loaded." },
      { status: denied ? 403 : 500, headers: PRIVATE_HEADERS },
    );
  }

  return NextResponse.json({
    balance: Number(balance ?? 0),
    entries: entries ?? [],
  }, { headers: PRIVATE_HEADERS });
}
