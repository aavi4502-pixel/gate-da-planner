import { createClient, type User } from "@supabase/supabase-js";
import { parseBackup, serialize } from "./backup.ts";
import { type Plan } from "./planner.ts";

export const SUPABASE_URL = "https://nmywmiyjqddwqyuysrqg.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY =
  "sb_publishable_F16UJFAL2h3-euckv-3YgQ_0TmOoYKe";

export const supabase =
  typeof window !== "undefined"
    ? createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      })
    : null;

export interface CloudUser {
  id: string;
  email: string;
}

export function toCloudUser(user: User | null | undefined): CloudUser | null {
  if (!user || !user.id) return null;
  return {
    id: user.id,
    email: user.email ?? "Signed-in user",
  };
}

export function validateCloudPlanPayload(rawPlan: unknown): Plan {
  const envelope = JSON.stringify({
    format: "gate-da-planner",
    version: 1,
    plan: rawPlan,
  });
  return parseBackup(envelope);
}

export async function signInCloud(email: string, password: string) {
  if (!supabase) throw new Error("Cloud sync is only available in the browser.");
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw error;
  return toCloudUser(data.user);
}

export async function signUpCloud(email: string, password: string) {
  if (!supabase) throw new Error("Cloud sync is only available in the browser.");
  const redirectTo =
    typeof window !== "undefined"
      ? `${window.location.origin}${window.location.pathname}`
      : undefined;
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: redirectTo ? { emailRedirectTo: redirectTo } : undefined,
  });
  if (error) throw error;
  return {
    user: toCloudUser(data.user),
    needsEmailConfirmation: !data.session,
  };
}

export async function signOutCloud() {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function pullCloudPlan(
  userId: string,
): Promise<{ plan: Plan; updatedAt: string } | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("user_plans")
    .select("plan, updated_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!data || !data.plan) return null;
  const validated = validateCloudPlanPayload(data.plan);
  return {
    plan: validated,
    updatedAt: String(data.updated_at ?? new Date().toISOString()),
  };
}

export async function pushCloudPlan(
  userId: string,
  plan: Plan,
): Promise<{ updatedAt: string }> {
  if (!supabase) throw new Error("Cloud sync is only available in the browser.");
  // Normalize via serialize -> parse so only validated, schema-clean fields are stored
  const cleanPlan = JSON.parse(serialize(plan)).plan;
  const { data, error } = await supabase
    .from("user_plans")
    .upsert(
      {
        user_id: userId,
        plan: cleanPlan,
      },
      { onConflict: "user_id" },
    )
    .select("updated_at")
    .single();
  if (error) throw error;
  return {
    updatedAt: String(data?.updated_at ?? new Date().toISOString()),
  };
}
