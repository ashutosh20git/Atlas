import type { Experiment } from "@/lib/content";
import { EmptyState } from "../EmptyState";
import { MarkStepButton } from "../MarkStepButton";
import { VideoEmbed } from "../VideoEmbed";

export function VideoPanel({ e }: { e: Experiment }) {
  const v = e.meta.video;
  if (!v) {
    return (
      <EmptyState title="Video not added yet">
        Preparation for this experiment counts three steps (manual, quiz and viva) until a lab video is added. Use the simulation in the
        Manual tab to see the method step by step.
      </EmptyState>
    );
  }
  return (
    <div>
      <VideoEmbed youtubeId={v.youtubeId} title={`${e.meta.title}: lab video`} />
      {v.timestamps.length ? (
        <ol className="mt-4 space-y-1">
          {v.timestamps.map((t) => (
            <li key={t.at}>
              <span className="inline-block w-14 font-mono text-sm">{t.at}</span> {t.label}
            </li>
          ))}
        </ol>
      ) : null}
      <div className="mt-5">
        <MarkStepButton subject={e.meta.subject} slug={e.meta.slug} step="video" label="Mark as watched" doneText="Video marked as watched." />
      </div>
    </div>
  );
}
