"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { startViva } from "@/app/actions/viva";
import { Button } from "../Button";

export function StartViva({ subject, slug, label = "Start a practice viva" }: { subject: string; slug: string; label?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  return (
    <div>
      <Button
        variant="primary"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await startViva(subject, slug);
            if (r.ok) router.refresh();
            else setMessage(r.message);
          })
        }
      >
        {pending ? "Choosing questions" : label}
      </Button>
      {message ? (
        <p role="alert" className="mt-3 rounded-sm bg-error px-3 py-2">
          {message}
        </p>
      ) : null}
    </div>
  );
}
