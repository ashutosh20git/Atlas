"use client";
import { useActionState, useId } from "react";
import { requestSignIn, type SignInState } from "@/app/actions/account";
import { site } from "@/config/site";
import { Button } from "./Button";

export function SignInForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<SignInState, FormData>(requestSignIn, { status: "idle" });
  const id = useId();
  if (state.status === "sent") {
    return (
      <div aria-live="polite">
        <p className="font-semibold">Check your email</p>
        <p className="mt-1">
          We sent a sign-in link to {state.message}. Open it on this device to finish signing in. The link works once.
        </p>
      </div>
    );
  }
  const domains = site.allowedEmailDomains as readonly string[];
  return (
    <form action={action} className="max-w-md" noValidate>
      <input type="hidden" name="next" value={next} />
      <label htmlFor={id} className="block font-semibold">
        Email
      </label>
      <p id={`${id}-hint`} className="text-sm text-muted">
        {domains.length ? `Use your college email (${domains.map((d) => `@${d}`).join(", ")}).` : "We email you a link. No password needed."}
      </p>
      <input
        id={id}
        name="email"
        type="email"
        autoComplete="email"
        required
        aria-describedby={`${id}-hint${state.status === "error" ? ` ${id}-error` : ""}`}
        aria-invalid={state.status === "error" ? true : undefined}
        className="mt-2 block min-h-11 w-full rounded-sm border border-control px-3"
      />
      {state.status === "error" ? (
        <p id={`${id}-error`} className="mt-2 rounded-sm bg-error px-3 py-2" role="alert">
          {state.message}
        </p>
      ) : null}
      <Button type="submit" variant="primary" className="mt-4" disabled={pending}>
        {pending ? "Sending the link" : "Email me a sign-in link"}
      </Button>
    </form>
  );
}
