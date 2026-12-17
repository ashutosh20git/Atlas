"use client";
import { useActionState, useId } from "react";
import { deleteAccount, type DeleteState } from "@/app/actions/account";
import { Button } from "./Button";

export function DeleteAccountForm() {
  const [state, action, pending] = useActionState<DeleteState, FormData>(deleteAccount, { status: "idle" });
  const id = useId();
  return (
    <form action={action} className="max-w-md">
      <label htmlFor={id} className="block">
        Type <span className="font-mono">delete</span> to confirm
      </label>
      <input id={id} name="confirm" autoComplete="off" className="mt-2 block min-h-11 w-full rounded-sm border border-control px-3" />
      {state.status === "error" ? (
        <p className="mt-2 rounded-sm bg-error px-3 py-2" role="alert">
          {state.message}
        </p>
      ) : null}
      <Button type="submit" className="mt-3" disabled={pending}>
        {pending ? "Deleting" : "Delete my account and data"}
      </Button>
    </form>
  );
}
