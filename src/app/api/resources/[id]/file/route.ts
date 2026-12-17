import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { BUCKET } from "@/lib/uploads";
import { adminClient } from "@/lib/supabase/admin";
import { serverClient } from "@/lib/supabase/server";
import { accountsEnabled, supabaseAnonKey, supabaseUrl } from "@/lib/supabase/env";
import { createClient } from "@supabase/supabase-js";

// Uploaded files are private. A visitor who may see the resource (RLS decides) gets a
// 60-second signed URL that downloads the file rather than opening it inline (guide 11).
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/resources/[id]/file">) {
  const { id } = await ctx.params;
  if (!accountsEnabled || !z.string().uuid().safeParse(id).success) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const sb = (await serverClient()) ?? createClient(supabaseUrl, supabaseAnonKey);
  const { data } = await sb.from("resources").select("title, storage_key").eq("id", id).maybeSingle();
  if (!data?.storage_key) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const ext = data.storage_key.split(".").pop();
  const name = `${data.title.replace(/[^A-Za-z0-9 _-]+/g, "").trim().slice(0, 80) || "resource"}.${ext}`;
  const { data: signed, error } = await adminClient().storage.from(BUCKET).createSignedUrl(data.storage_key, 60, { download: name });
  if (error || !signed) return NextResponse.json({ error: "The file is not available right now." }, { status: 503 });
  return NextResponse.redirect(signed.signedUrl, { status: 303, headers: { "cache-control": "no-store" } });
}
