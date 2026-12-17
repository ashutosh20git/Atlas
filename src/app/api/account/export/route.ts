import { NextResponse } from "next/server";
import { currentUser } from "@/lib/supabase/server";

// "Export my data" (guide 12): everything stored about the signed-in student, as JSON.
export async function GET() {
  const { sb, user } = await currentUser();
  if (!sb || !user) return NextResponse.json({ error: "Sign in to export your data." }, { status: 401 });
  const [profile, progress, attempts, turns, resources] = await Promise.all([
    sb.from("profiles").select("display_name, batch, email_reminders, created_at").eq("id", user.id).single(),
    sb.from("step_progress").select("subject, experiment_slug, step, best_score, completed_at"),
    sb.from("viva_attempts").select("id, subject, experiment_slug, status, score, created_at, finished_at"),
    sb.from("viva_turns").select("attempt_id, position, question_id, answer, follow_up, follow_up_answer, grade"),
    sb.from("resources").select("title, course, module, kind, status, created_at").eq("submitted_by", user.id),
  ]);
  const body = {
    exported_at: new Date().toISOString(),
    email: user.email,
    profile: profile.data,
    progress: progress.data ?? [],
    viva_attempts: attempts.data ?? [],
    viva_turns: turns.data ?? [],
    submitted_resources: resources.data ?? [],
  };
  return new NextResponse(JSON.stringify(body, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="atlas-my-data.json"`,
      "cache-control": "no-store",
    },
  });
}
