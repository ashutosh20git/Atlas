import { DataTable, td, th } from "./DataTable";

/** A blank observation table to copy into the journal. */
export function ObservationTable({ columns, rows }: { columns: string[]; rows: number }) {
  return (
    <div className="mb-3">
      <DataTable caption="Observation table to copy into your journal">
        <thead>
          <tr>
            {columns.map((c, i) => (
              <th key={`${c}-${i}`} scope="col" className={th}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }, (_, r) => (
            <tr key={r}>
              {columns.map((c, i) => (
                <td key={`${c}-${i}`} className={`${td} h-11`}>
                  {i === 0 ? String.fromCharCode(65 + r) : ""}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </DataTable>
    </div>
  );
}
