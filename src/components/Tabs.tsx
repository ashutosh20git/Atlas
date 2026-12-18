"use client";
import { useRef, type KeyboardEvent, type ReactNode } from "react";

export type TabItem = { id: string; label: string; panel: ReactNode };

/**
 * ARIA tabs pattern: Left/Right/Home/End move between tabs and select them.
 * Inactive panels stay mounted (hidden) so simulator and quiz state survive tab changes.
 */
export function Tabs({
  label,
  items,
  selected,
  onSelect,
  idPrefix,
}: {
  label: string;
  items: TabItem[];
  selected: string;
  onSelect: (id: string) => void;
  idPrefix: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const current = Math.max(0, items.findIndex((t) => t.id === selected));

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const last = items.length - 1;
    // Move from the focused tab, not the selected one: selection can lag a render behind.
    const from = refs.current.findIndex((el) => el === e.target);
    const at = from >= 0 ? from : current;
    const to =
      e.key === "ArrowRight" ? (at === last ? 0 : at + 1)
      : e.key === "ArrowLeft" ? (at === 0 ? last : at - 1)
      : e.key === "Home" ? 0
      : e.key === "End" ? last
      : null;
    if (to === null) return;
    e.preventDefault();
    onSelect(items[to].id);
    refs.current[to]?.focus();
  };

  return (
    <div>
      <div
        role="tablist"
        aria-label={label}
        onKeyDown={onKeyDown}
        // Six or more tabs do not fit one row on a phone: two rows of three, so none is hidden.
        className={`border-b border-line ${items.length > 5 ? "grid grid-cols-3 sm:flex" : "flex overflow-x-auto"}`}
      >
        {items.map((t, i) => {
          const active = i === current;
          return (
            <button
              key={t.id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              id={`${idPrefix}-tab-${t.id}`}
              role="tab"
              type="button"
              aria-selected={active}
              aria-controls={`${idPrefix}-panel-${t.id}`}
              tabIndex={active ? 0 : -1}
              onClick={() => onSelect(t.id)}
              className={`-mb-px min-h-11 min-w-11 flex-auto shrink-0 border-b-[3px] px-1 text-base whitespace-nowrap sm:flex-none sm:px-4 ${
                active ? "border-accent font-semibold text-ink" : "border-transparent text-muted hover:text-ink"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>
      {items.map((t, i) => (
        <div
          key={t.id}
          id={`${idPrefix}-panel-${t.id}`}
          role="tabpanel"
          aria-labelledby={`${idPrefix}-tab-${t.id}`}
          hidden={i !== current}
          tabIndex={0}
          className="pt-6 focus-visible:outline-offset-4"
        >
          {t.panel}
        </div>
      ))}
    </div>
  );
}
