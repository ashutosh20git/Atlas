/** A row of labelled results. */
export function Stats({ items, cols = 4 }: { items: [string, string][]; cols?: 2 | 3 | 4 | 6 }) {
  const grid = { 2: "sm:grid-cols-2", 3: "sm:grid-cols-3", 4: "sm:grid-cols-4", 6: "sm:grid-cols-3 lg:grid-cols-6" }[cols];
  return (
    <dl className={`grid grid-cols-2 gap-x-8 gap-y-3 ${grid}`}>
      {items.map(([k, v]) => (
        <div key={k}>
          <dt className="text-sm text-muted">{k}</dt>
          <dd className="text-lg font-semibold tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
