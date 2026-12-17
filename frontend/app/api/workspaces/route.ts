import { NextResponse } from "next/server";
import { createClient, getVerifiedUser } from "@/lib/supabase/server";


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


export async function POST(request: NextRequest) {
  const user = await getVerifiedUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const raw = await request.text();
  if (raw.length > 2_000) {
    return NextResponse.json({ error: "Request is too large." }, { status: 413 });
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid JSON request." }, { status: 400 });
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "A JSON object is required." }, { status: 400 });
  }

  const name = (body as Record<string, unknown>).name;
  if (typeof name !== "string" || name.trim().length < 1 || name.trim().length > 100) {
    return NextResponse.json({ error: "Workspace name must be between 1 and 100 characters." }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: workspaceId, error } = await supabase.rpc("create_workspace", {
    workspace_name: name.trim(),
  });

  if (error || typeof workspaceId !== "string") {
    return NextResponse.json(
      { error: "The workspace could not be created. Confirm the latest workspace migration is applied." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    workspace: { id: workspaceId, name: name.trim() },
  }, {
    status: 201,
    headers: { "Cache-Control": "private, no-store" },
  });
}
