"use client";
import { useState } from "react";
import { Button } from "./Button";

/** Privacy-enhanced YouTube embed, loaded only when the student asks for it (guide 6.2). */
export function VideoEmbed({ youtubeId, title }: { youtubeId: string; title: string }) {
  const [on, setOn] = useState(false);
  return on ? (
    <div className="aspect-video w-full max-w-[800px]">
      <iframe
        className="h-full w-full rounded-sm border border-line"
        src={`https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1&rel=0`}
        title={title}
        allow="autoplay; encrypted-media; picture-in-picture"
        allowFullScreen
      />
    </div>
  ) : (
    <div className="flex aspect-video w-full max-w-[800px] items-center justify-center rounded-sm border border-line bg-side">
      <Button onClick={() => setOn(true)}>Load video from YouTube</Button>
    </div>
  );
}
