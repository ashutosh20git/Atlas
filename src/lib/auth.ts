import "server-only";
import { currentUser } from "./supabase/server";

export type Role = "student" | "contributor" | "reviewer" | "admin";

/** The signed-in user and their role, read from user_roles (never from user metadata). */
export async function currentUserWithRole() {
  const { sb, user } = await currentUser();
  if (!sb || !user) return { sb, user: null, role: null } as const;
  const { data } = await sb.from("user_roles").select("role").eq("user_id", user.id).single();
  return { sb, user, role: (data?.role ?? "student") as Role } as const;
}

export const isStaff = (r: Role | null) => r === "reviewer" || r === "admin";
