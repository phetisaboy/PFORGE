import { NextResponse } from "next/server";
import { createClient, getVerifiedUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getVerifiedUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("workspaces")
    .select("id, name, created_at, updated_at")
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json(
      { error: "Workspace records could not be loaded." },
      { status: 500 }
    );
  }

  // Row-level security limits this result to workspaces the signed-in user belongs to.
  return NextResponse.json(
    { workspaces: data ?? [] },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
