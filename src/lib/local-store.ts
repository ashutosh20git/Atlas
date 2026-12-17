"use client";
import { useSyncExternalStore } from "react";

// A tiny localStorage-backed store. Every access is wrapped in try/catch: private
// browsing and full storage must never break a page (guide 6.1).

type Listener = () => void;

export function createLocalStore<T>(key: string, fallback: T, parse: (raw: unknown) => T) {
  const listeners = new Set<Listener>();
  let cachedRaw: string | null | undefined;
  let cachedValue: T = fallback;

  const read = (): T => {
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(key);
    } catch {
      raw = null;
    }
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      try {
        cachedValue = raw === null ? fallback : parse(JSON.parse(raw));
      } catch {
        cachedValue = fallback;
      }
    }
    return cachedValue;
  };

  const write = (next: T) => {
    try {
      window.localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Storage unavailable: keep the value for this page view only.
      cachedRaw = undefined;
      cachedValue = next;
    }
    listeners.forEach((l) => l());
  };

  const subscribe = (l: Listener) => {
    listeners.add(l);
    const onStorage = (e: StorageEvent) => {
      if (e.key === key) l();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(l);
      window.removeEventListener("storage", onStorage);
    };
  };

  /** Returns undefined on the server and during hydration, so pages render a neutral state first. */
  function useValue(): T | undefined {
    return useSyncExternalStore<T | undefined>(subscribe, read, () => undefined);
  }

  return { read, write, useValue };
}
