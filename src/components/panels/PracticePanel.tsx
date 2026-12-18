"use client";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { benchFor } from "@/lib/sim/pege/benches";

// The bench (and three.js) loads only when the Practice lab tab is first shown: inactive tab
// panels stay mounted but hidden, so wait until this panel is visible.
const Bench = dynamic(() => import("../sim/pege/Bench").then((m) => m.Bench), { ssr: false, loading: () => <p className="mt-4 text-muted">Loading the bench.</p> });

export function PracticePanel({ subject, slug }: { subject: string; slug: string }) {
  const setup = benchFor(subject, slug);
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || shown) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setShown(true);
    });
    io.observe(el);
    return () => io.disconnect();
  }, [shown]);
  if (!setup) return null;
  return (
    <div ref={ref}>
      <h2 className="text-lg font-semibold">Practice lab</h2>
      <p className="mt-2 max-w-[70ch]">
        Practise this experiment on a virtual bench before your lab session: wire it in order, switch on, change the settings and record readings into an observation table.
      </p>
      {shown ? <Bench setup={setup} /> : <p className="mt-4 text-muted">Loading the bench.</p>}
    </div>
  );
}
