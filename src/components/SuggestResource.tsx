"use client";
import Link from "next/link";
import { useActionState } from "react";
import { submitResource, type FormState } from "@/app/actions/library";
import { useSession } from "@/lib/session";
import { Button } from "./Button";
import { ResourceFields } from "./ResourceFields";

export function SuggestResource({ course }: { course: string }) {
  const s = useSession();
  const [state, action, pending] = useActionState<FormState, FormData>(submitResource, { status: "idle" });
  if (s.status === "off" || s.status === "loading") return null;
  return (
    <section aria-labelledby="suggest" className="mt-12">
      <h2 id="suggest" className="text-lg font-semibold">Suggest a resource</h2>
      {s.status !== "signed-in" ? (
        <p className="mt-2 text-muted">
          <Link href={`/signin?next=/library/${course}`}>Sign in</Link> to suggest notes, a past paper or a useful link. A reviewer checks every suggestion first.
        </p>
      ) : state.status === "ok" ? (
        <p className="mt-2 rounded-sm bg-ok px-3 py-2" role="status">{state.message}</p>
      ) : (
        <form action={action} className="mt-3">
          <p className="mb-4 max-w-[70ch] text-muted">Give a link or upload a file. Only you and reviewers see it until it is approved.</p>
          <ResourceFields courses={[]} fixedCourse={course} />
          {state.status === "error" ? (
            <p className="mt-3 max-w-2xl rounded-sm bg-error px-3 py-2" role="alert">{state.message}</p>
          ) : null}
          <Button type="submit" className="mt-4" disabled={pending}>{pending ? "Sending" : "Send for review"}</Button>
        </form>
      )}
    </section>
  );
}
