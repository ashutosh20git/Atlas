"use client";
import { useSyncExternalStore } from "react";

// Who is signed in, as seen by this browser. "off" means accounts are not set up.
export type Session = { status: "off" | "loading" | "signed-out" } | { status: "signed-in"; email: string };

let current: Session = { status: "loading" };
const listeners = new Set<() => void>();

export function setSession(s: Session) {
  current = s;
  listeners.forEach((l) => l());
}
export function getSession() {
  return current;
}
export function useSession(): Session {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => ({ status: "loading" }) as Session,
  );
}
