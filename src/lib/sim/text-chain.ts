// Expt 7: text → Huffman → Hamming (7,4) → binary symmetric channel → decode → text.
import { huffmanTree, type TreeNode } from "./huffman";
import { lbc } from "./linear-block";

export const MAX_TEXT = 500;

/** Small seeded generator so a run can be repeated exactly. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type CodeTable = { byte: number; count: number; code: string }[];

function buildCode(bytes: Uint8Array): { table: CodeTable; tree: TreeNode | null; map: Map<number, string> } {
  const counts = new Map<number, number>();
  for (const b of bytes) counts.set(b, (counts.get(b) ?? 0) + 1);
  const syms = [...counts.keys()].sort((a, b) => a - b);
  const map = new Map<number, string>();
  if (syms.length === 1) {
    map.set(syms[0], "0");
    return { table: [{ byte: syms[0], count: counts.get(syms[0])!, code: "0" }], tree: null, map };
  }
  const tree = huffmanTree(syms.map((s) => counts.get(s)!));
  const walk = (n: TreeNode, prefix: string) => {
    if (n.children) {
      walk(n.children[0], prefix + "0");
      walk(n.children[1], prefix + "1");
    } else map.set(syms[n.symbol!], prefix);
  };
  walk(tree, "");
  // Swap tree symbol indices for real byte values.
  const relabel = (n: TreeNode): TreeNode => (n.children ? { ...n, children: [relabel(n.children[0]), relabel(n.children[1])] } : { ...n, symbol: syms[n.symbol!] });
  return { table: syms.map((s) => ({ byte: s, count: counts.get(s)!, code: map.get(s)! })), tree: relabel(tree), map };
}

function huffmanDecode(bits: readonly number[], tree: TreeNode | null, only: number | undefined): number[] {
  if (!tree) return bits.map(() => only!);
  const out: number[] = [];
  let n = tree;
  for (const b of bits) {
    n = n.children![b === 0 ? 0 : 1];
    if (!n.children) {
      out.push(n.symbol!);
      n = tree;
    }
  }
  return out;
}

function bsc(bits: readonly number[], p: number, rand: () => number): { out: number[]; flips: number } {
  let flips = 0;
  const out = bits.map((b) => {
    if (rand() < p) {
      flips++;
      return b ^ 1;
    }
    return b;
  });
  return { out, flips };
}

const decoder = new TextDecoder("utf-8", { fatal: false });

export type ChainOptions = { errorRate: number; seed: number; channelCoding: boolean };

export function runChain(text: string, opts: ChainOptions) {
  if (text.length === 0) throw new RangeError("Type some text first.");
  if (text.length > MAX_TEXT) throw new RangeError(`Use at most ${MAX_TEXT} characters.`);
  const p = Math.min(0.5, Math.max(0, opts.errorRate));
  const bytes = new TextEncoder().encode(text);
  const { table, tree, map } = buildCode(bytes);
  const only = table.length === 1 ? table[0].byte : undefined;
  const huff = [...bytes].flatMap((b) => map.get(b)!.split("").map(Number));

  // With Hamming (7,4)
  const padded = [...huff, ...new Array((4 - (huff.length % 4)) % 4).fill(0)];
  const coded: number[] = [];
  for (let i = 0; i < padded.length; i += 4) coded.push(...lbc.encode(padded.slice(i, i + 4)));
  const rx = bsc(coded, p, mulberry32(opts.seed));
  let blocksCorrected = 0;
  const decodedBits: number[] = [];
  for (let i = 0; i < rx.out.length; i += 7) {
    const d = lbc.decode(rx.out.slice(i, i + 7));
    if (d.errorPosition !== null) blocksCorrected++;
    decodedBits.push(...d.message);
  }
  const afterHamming = decodedBits.slice(0, huff.length);
  const residualBitErrors = afterHamming.reduce((s, b, i) => s + (b !== huff[i] ? 1 : 0), 0);
  const recovered = decoder.decode(new Uint8Array(huffmanDecode(afterHamming, tree, only)));

  // Without channel coding, same channel conditions
  const rxU = bsc(huff, p, mulberry32(opts.seed));
  const uncodedText = decoder.decode(new Uint8Array(huffmanDecode(rxU.out, tree, only)));

  return {
    table,
    sizes: { textBits: bytes.length * 8, huffmanBits: huff.length, channelBits: coded.length },
    bitErrorsAdded: rx.flips,
    blocksCorrected,
    residualBitErrors,
    recovered,
    uncoded: { bitErrors: rxU.flips, recovered: uncodedText },
  };
}
