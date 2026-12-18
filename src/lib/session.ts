import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { readEnv } from "@/lib/env";
import { demoDashboard } from "@/lib/store/demo";
import { liveDashboard } from "@/lib/store/live";
import type { Dashboard } from "@/lib/store/types";
import { userClient } from "@/lib/supabase";

/** Every dashboard page and action starts here, so none can run without a checked session. */
export const requireDashboard = cache(async (): Promise<Dashboard> => {
  const env = readEnv();
  if (!env) return demoDashboard;
  const db = await userClient(env);
  const { data } = await db.auth.getClaims();
  if (!data?.claims) redirect("/login");
  const { data: workspace, error } = await db.from("workspaces").select("id, name, slug").order("created_at").limit(1).maybeSingle();
  if (error) throw new Error(error.message);
  if (!workspace) redirect("/setup");
  return liveDashboard(env, db, workspace);
});
