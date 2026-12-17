"use client";
import type { AuthChangeEvent, Session as SbSession } from "@supabase/supabase-js";
import { useEffect } from "react";
import { syncProgress, saveBatch } from "@/app/actions/account";
import { site, type Batch } from "@/config/site";
import { readBatch, setBatchLocal } from "@/lib/batch";
import { clearProgress, readProgress, replaceProgress } from "@/lib/progress";
import { setSession } from "@/lib/session";
import { browserClient } from "@/lib/supabase/browser";

/**
 * Keeps this browser and the account in step. On sign-in, progress made while signed out is
 * merged into the account (guide 13, phase 2). On sign-out, local progress is cleared so the
 * next person on a shared computer does not see it.
 */
export function AuthSync() {
  useEffect(() => {
    const sb = browserClient();
    if (!sb) {
      setSession({ status: "off" });
      return;
    }
    let synced: string | null = null;
    const sync = async (userId: string) => {
      if (synced === userId) return;
      synced = userId;
      const r = await syncProgress(readProgress());
      if (!r.ok) return;
      replaceProgress(r.progress);
      const local = readBatch();
      if (r.batch && (site.batches as readonly string[]).includes(r.batch)) setBatchLocal(r.batch as Batch);
      else if (local) saveBatch(local).catch(() => undefined);
    };
    const { data } = sb.auth.onAuthStateChange((event: AuthChangeEvent, session: SbSession | null) => {
      if (session?.user) {
        setSession({ status: "signed-in", email: session.user.email ?? "" });
        void sync(session.user.id);
      } else {
        if (event === "SIGNED_OUT" && synced) {
          clearProgress();
          setBatchLocal(null);
        }
        synced = null;
        setSession({ status: "signed-out" });
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return null;
}
