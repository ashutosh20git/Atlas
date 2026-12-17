/** A small binary matrix in code font, with an accessible caption. */
export function Matrix({ name, rows, split }: { name: string; rows: readonly (readonly number[])[]; split?: number }) {
  return (
    <figure className="min-w-0">
      <figcaption className="text-sm text-muted">{name}</figcaption>
      <table className="mt-1 font-mono" aria-label={`${name}: ${rows.map((r) => r.join("")).join(", ")}`}>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((v, j) => (
                <td key={j} className={`px-1.5 py-0.5 text-center ${split !== undefined && j === split ? "border-l border-control pl-2" : ""}`}>
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
