// Expt 5: rate 1/2, constraint length 3, generators 7 and 5 (octal), two zero tail bits.
// State = (s1, s2) as 2·s1 + s2, where s1 is the latest input bit.

export const STATES = ["00", "01", "10", "11"] as const;

export function branch(state: number, u: number) {
  const s1 = (state >> 1) & 1;
  const s2 = state & 1;
  return { out: [u ^ s1 ^ s2, u ^ s2] as [number, number], next: (u << 1) | s1 };
}

export function convEncode(msg: readonly number[]): number[] {
  let s = 0;
  const out: number[] = [];
  for (const u of [...msg, 0, 0]) {
    const b = branch(s, u);
    out.push(...b.out);
    s = b.next;
  }
  return out;
}

export type TrellisStep = {
  received: [number, number];
  /** Path metric per state after this step (Infinity = unreachable). */
  metrics: number[];
  /** Surviving predecessor and input bit per state, or null if unreachable. */
  survivor: ({ from: number; input: number; branchMetric: number } | null)[];
  /** The losing branch into each state, if there was one. */
  discarded: ({ from: number; input: number; pathMetric: number } | null)[];
};

const hamming = (a: readonly number[], b: readonly number[]) => a.reduce((s, v, i) => s + (v !== b[i] ? 1 : 0), 0);

/** Hard-decision Viterbi. Ties keep the branch from the lower-numbered state. */
export function viterbi(received: readonly number[], msgLength: number) {
  let metrics = [0, Infinity, Infinity, Infinity];
  const steps: TrellisStep[] = [];
  for (let t = 0; t < received.length / 2; t++) {
    const rx: [number, number] = [received[2 * t], received[2 * t + 1]];
    const tail = t >= msgLength;
    const next = [Infinity, Infinity, Infinity, Infinity];
    const survivor: TrellisStep["survivor"] = [null, null, null, null];
    const discarded: TrellisStep["discarded"] = [null, null, null, null];
    for (let s = 0; s < 4; s++) {
      if (metrics[s] === Infinity) continue;
      for (const u of tail ? [0] : [0, 1]) {
        const b = branch(s, u);
        const bm = hamming(b.out, rx);
        const pm = metrics[s] + bm;
        const cur = survivor[b.next];
        if (!cur || pm < next[b.next]) {
          if (cur) discarded[b.next] = { from: cur.from, input: cur.input, pathMetric: next[b.next] };
          next[b.next] = pm;
          survivor[b.next] = { from: s, input: u, branchMetric: bm };
        } else {
          discarded[b.next] = { from: s, input: u, pathMetric: pm };
        }
      }
    }
    metrics = next;
    steps.push({ received: rx, metrics: [...next], survivor, discarded });
  }
  // Trace back from state 00.
  const survivorStates: number[] = [0];
  const bitsOut: number[] = [];
  let s = 0;
  for (let t = steps.length - 1; t >= 0; t--) {
    const sv = steps[t].survivor[s]!;
    bitsOut.unshift(sv.input);
    s = sv.from;
    survivorStates.unshift(s);
  }
  return { steps, decoded: bitsOut.slice(0, msgLength), pathMetric: metrics[0], survivorStates };
}
