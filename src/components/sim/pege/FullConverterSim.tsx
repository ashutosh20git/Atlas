"use client";
import dynamic from "next/dynamic";
import { useState } from "react";
import { Button } from "../../Button";
import { ConverterSim } from "./ConverterSim";

// The bench loads only when the student opens it (guide 8.2).
const Bench = dynamic(() => import("./Bench").then((m) => m.Bench), { ssr: false, loading: () => <p className="mt-4 text-muted">Loading the bench.</p> });

export function FullConverterSim({ subject, slug }: { subject: string; slug: string }) {
  const [open, setOpen] = useState(false);
  return (
    <ConverterSim subject={subject} slug={slug} type="full">
      {open ? (
        <Bench />
      ) : (
        <div className="mt-6">
          <Button onClick={() => setOpen(true)}>Open the virtual bench</Button>
          <p className="mt-2 text-sm text-muted">Practise the wiring order and take readings into an observation table.</p>
        </div>
      )}
    </ConverterSim>
  );
}
