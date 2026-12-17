// SAMPLE TIMETABLE. Not the real schedule. The UI labels every date from this file
// "Sample timetable". Used only when accounts are off; with Supabase connected the
// timetable comes from the practical_slots table, edited on /admin.
// Times are Asia/Kolkata (+05:30).

export type Slot = {
  batch: string;
  subject: string;
  experimentSlug: string;
  startsAt: string;
  endsAt: string;
  isSample: true;
};

const itctOrder = ["huffman", "dmc", "linear-block-codes", "shift-register-encoder", "viterbi", "bch-rs", "text-file-chain", "ldpc-5g"];

function weekly(batch: string, firstDay: string): Slot[] {
  const start = new Date(`${firstDay}T10:15:00+05:30`);
  return itctOrder.map((experimentSlug, week) => {
    const s = new Date(start.getTime() + week * 7 * 86_400_000);
    const e = new Date(s.getTime() + 2 * 3_600_000);
    return { batch, subject: "itct", experimentSlug, startsAt: s.toISOString(), endsAt: e.toISOString(), isSample: true };
  });
}

export const sampleTimetable: Slot[] = [
  ...weekly("B1", "2027-01-11"),
  ...weekly("B2", "2027-01-12"),
  ...weekly("B3", "2027-01-13"),
];
