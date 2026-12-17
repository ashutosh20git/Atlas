"use client";
import { useSyncExternalStore } from "react";

// The current minute, read only in the browser so prerendering never depends on the time.
let minute = 0;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;

function subscribe(l: () => void) {
  listeners.add(l);
  if (!timer) {
    timer = setInterval(() => {
      minute = Math.floor(Date.now() / 60_000);
      listeners.forEach((x) => x());
    }, 30_000);
  }
  return () => {
    listeners.delete(l);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

function snapshot() {
  if (minute === 0) minute = Math.floor(Date.now() / 60_000);
  return minute;
}

/** A Date for the current minute, or null before hydration. */
export function useNow(): Date | null {
  const m = useSyncExternalStore(subscribe, snapshot, () => 0);
  return m === 0 ? null : new Date(m * 60_000);
}
