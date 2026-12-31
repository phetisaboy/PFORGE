"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export type GrantState = {
  status: "idle" | "success" | "error";
  message: string;
};

const ADMIN_EMAIL = "aboderinsemilore504@gmail.com";

export async function grantWorkspaceCredits(
  _previousState: GrantState,
  formData: FormData,
): Promise<GrantState> {
  try {
    const authClient = await createClient();
    const { data: { user }, error: authError } = await authClient.auth.getUser();

    if (authError || !user?.email || user.email.toLowerCase() !== ADMIN_EMAIL) {
      return { status: "error", message: "Not found." };
    }

    const workspaceId = String(formData.get("workspaceId") ?? "").trim();
    const creditsValue = String(formData.get("credits") ?? "").trim();
    const note = String(formData.get("note") ?? "").trim();
    const credits = Number(creditsValue);

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(workspaceId) ||
      !/^\d+$/.test(creditsValue) ||
      !Number.isSafeInteger(credits) ||
      credits < 1 ||
      credits > 100000 ||
      note.length < 1 ||
      note.length > 240
    ) {
      return { status: "error", message: "Enter a valid workspace, 1–100000 credits, and a note of 1–240 characters." };
    }

    const serviceClient = createServiceRoleClient();
    const { error } = await serviceClient.rpc("admin_grant_credits", {
      target_workspace_id: workspaceId,
      credits,
      note,
    });

    if (error) {
      return { status: "error", message: "The credit grant failed. No balance was changed." };
    }

    revalidatePath("/admin/credits");
    return { status: "success", message: `Granted ${credits} credits successfully.` };
  } catch {
    return { status: "error", message: "The request could not be completed. No changes were confirmed." };
  }
}
