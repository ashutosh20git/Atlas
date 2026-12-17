// Timetable CSV import (guide 13, Phase 4). Pure function: the admin action calls it,
// shows every error with its line number, and imports nothing unless the whole file is valid.

export type SlotRow = { batch: string; subject: string; experiment_slug: string; starts_at: string; ends_at: string };
export type CsvError = { line: number; message: string };

export const CSV_HEADER = ["batch", "subject", "experiment_slug", "starts_at", "ends_at"] as const;
export const MAX_CSV_ROWS = 500;

/** Split one CSV line, honouring double quotes ("" inside quotes is a quote). */
function splitLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

/** "2027-01-11 10:15" is read as Asia/Kolkata time; ISO strings with Z or an offset are kept. */
export function parseTime(s: string): Date | null {
  let d: Date;
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(s)) d = new Date(`${s.replace(" ", "T")}:00+05:30`);
  else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(s)) d = new Date(s);
  else return null;
  return Number.isNaN(d.getTime()) ? null : d;
}

export function parseTimetableCsv(text: string, known: ReadonlySet<string>): { rows: SlotRow[]; errors: CsvError[] } {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/);
  const errors: CsvError[] = [];
  const header = splitLine(lines[0] ?? "").map((h) => h.toLowerCase());
  if (header.join(",") !== CSV_HEADER.join(",")) {
    return { rows: [], errors: [{ line: 1, message: `The first line must be: ${CSV_HEADER.join(",")}` }] };
  }
  const body = lines.slice(1).map((l, i) => ({ l, line: i + 2 })).filter((x) => x.l.trim() !== "");
  if (body.length > MAX_CSV_ROWS) return { rows: [], errors: [{ line: 1, message: `Import at most ${MAX_CSV_ROWS} rows at a time.` }] };
  if (body.length === 0) return { rows: [], errors: [{ line: 2, message: "The file has no rows." }] };

  const rows: SlotRow[] = [];
  const seen = new Map<string, number>();
  for (const { l, line } of body) {
    const f = splitLine(l);
    if (f.length !== 5) {
      errors.push({ line, message: `Expected 5 values, found ${f.length}.` });
      continue;
    }
    const [batch, subject, slug, s, e] = f;
    if (!/^[A-Za-z0-9-]{1,12}$/.test(batch)) {
      errors.push({ line, message: `Batch "${batch}" must be 1 to 12 letters, digits or hyphens.` });
      continue;
    }
    if (!known.has(`${subject}/${slug}`)) {
      errors.push({ line, message: `No experiment ${subject}/${slug}. Use the subject and slug from the experiment's address.` });
      continue;
    }
    const start = parseTime(s);
    const end = parseTime(e);
    if (!start || !end) {
      errors.push({ line, message: 'Write times as "2027-01-11 10:15" (India time) or as an ISO time with an offset.' });
      continue;
    }
    if (end <= start) {
      errors.push({ line, message: "The end time must be after the start time." });
      continue;
    }
    const k = `${batch}/${subject}/${slug}`;
    if (seen.has(k)) {
      errors.push({ line, message: `Batch ${batch} has ${subject}/${slug} twice (first on line ${seen.get(k)}).` });
      continue;
    }
    seen.set(k, line);
    rows.push({ batch, subject, experiment_slug: slug, starts_at: start.toISOString(), ends_at: end.toISOString() });
  }
  return errors.length ? { rows: [], errors } : { rows, errors };
}
