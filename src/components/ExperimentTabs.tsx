"use client";
import { Suspense, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { Tabs } from "./Tabs";

export const TAB_IDS = ["manual", "practice", "video", "quiz", "viva", "references"] as const;
export type TabId = (typeof TAB_IDS)[number];
const LABELS: Record<TabId, string> = { manual: "Manual", practice: "Practice lab", video: "Video", quiz: "Quiz", viva: "Viva", references: "References" };

/** The Practice lab tab is optional: it is shown only for experiments that have a bench. */
type Panels = Omit<Record<TabId, ReactNode>, "practice"> & { practice?: ReactNode };

const shown = (panels: Panels) => TAB_IDS.filter((id) => id !== "practice" || panels.practice);

function isTab(panels: Panels, v: string | null): v is TabId {
  return v !== null && (shown(panels) as readonly string[]).includes(v);
}

function TabsView({ panels, selected, onSelect }: { panels: Panels; selected: TabId; onSelect: (id: string) => void }) {
  return (
    <Tabs
      label="Experiment sections"
      idPrefix="exp"
      selected={selected}
      onSelect={onSelect}
      items={shown(panels).map((id) => ({ id, label: LABELS[id], panel: panels[id] }))}
    />
  );
}

function UrlTabs({ panels }: { panels: Panels }) {
  // The URL is the single source of truth. replaceState updates useSearchParams
  // without remounting, so simulator and quiz state are kept.
  const tab = useSearchParams().get("tab");
  const select = (id: string) => {
    if (!isTab(panels, id)) return;
    const url = new URL(window.location.href);
    url.searchParams.set("tab", id);
    url.hash = "";
    window.history.replaceState(null, "", url);
  };
  return <TabsView panels={panels} selected={isTab(panels, tab) ? tab : "manual"} onSelect={select} />;
}

function StaticTabs({ panels }: { panels: Panels }) {
  const [selected, setSelected] = useState<TabId>("manual");
  return <TabsView panels={panels} selected={selected} onSelect={(id) => isTab(panels, id) && setSelected(id)} />;
}

/** The open tab lives in the URL (?tab=quiz) so links can be shared (guide 6.2). */
export function ExperimentTabs({ panels }: { panels: Panels }) {
  return (
    <Suspense fallback={<StaticTabs panels={panels} />}>
      <UrlTabs panels={panels} />
    </Suspense>
  );
}
