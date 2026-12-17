import "server-only";
import { createClient } from "@supabase/supabase-js";
import { cacheLife, cacheTag } from "next/cache";
import { sampleTimetable } from "@content/timetable.sample";
import type { OverviewSlot } from "@/components/overview-types";
import { visibleSubjects } from "@/lib/content";
import { accountsEnabled, supabaseAnonKey, supabaseUrl } from "@/lib/supabase/env";

// Public data, read without a session so it can be cached. RLS still applies (anon role).
const anon = () => createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false } });

/**
 * Timetable for the overview. With accounts on, it comes from practical_slots (edited on
 * /admin); otherwise from the labelled sample file. Admin edits call updateTag("timetable").
 */
export async function getSlots(): Promise<OverviewSlot[]> {
  "use cache";
  cacheTag("timetable");
  cacheLife("hours");
  const visible = new Set<string>(visibleSubjects().map((s) => s.slug));
  if (!accountsEnabled) return sampleTimetable.filter((s) => visible.has(s.subject));
  const { data, error } = await anon().from("practical_slots").select("batch, subject, experiment_slug, starts_at, ends_at, is_sample").order("starts_at");
  if (error) throw new Error(`Could not load the timetable: ${error.message}`);
  return data
    .filter((r) => visible.has(r.subject))
    .map((r) => ({
      batch: r.batch,
      subject: r.subject,
      experimentSlug: r.experiment_slug,
      startsAt: new Date(r.starts_at).toISOString(),
      endsAt: new Date(r.ends_at).toISOString(),
      isSample: r.is_sample,
    }));
}

export type PublicResource = {
  id: string;
  course: string;
  module: number;
  kind: "notes" | "slides" | "past_paper" | "assignment" | "lab_manual";
  title: string;
  source_label: string;
  permission_note: string;
  external_url: string | null;
  has_file: boolean;
  checked_by: string | null;
  checked_on: string | null;
};

/** Approved resources for one course. Empty when accounts are off. */
export async function getApprovedResources(course: string): Promise<PublicResource[]> {
  "use cache";
  cacheTag("resources");
  cacheLife("hours");
  if (!accountsEnabled) return [];
  const { data, error } = await anon()
    .from("resources")
    .select("id, course, module, kind, title, source_label, permission_note, external_url, storage_key, checked_by, checked_on")
    .eq("course", course)
    .eq("status", "approved")
    .order("module")
    .order("title");
  if (error) throw new Error(`Could not load resources: ${error.message}`);
  return data.map(({ storage_key, ...r }) => ({ ...r, has_file: Boolean(storage_key) }));
}

export const KIND_LABEL: Record<PublicResource["kind"], string> = {
  notes: "Notes",
  slides: "Slides",
  past_paper: "Past paper",
  assignment: "Assignment",
  lab_manual: "Lab manual",
};
