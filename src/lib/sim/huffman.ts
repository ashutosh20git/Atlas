// Huffman and Shannon-Fano source coding for ITCT Expt 1.
// Pure functions only: no React, no DOM. See ATLAS_BUILD_GUIDE.md section 8.1.

export type Method = "huffman" | "shannon-fano";

export const MIN_COUNT = 1;
export const MAX_COUNT = 16;

/** A code tree node. Leaves carry `symbol` (index into the input). children[0] is the 0-branch. */
export type TreeNode = {
  weight: number;
  symbol?: number;
  children?: [TreeNode, TreeNode];
};

export type SymbolResult = {
  index: number;
  count: number;
  p: number;
  /** Self-information, -log2 p, in bits. */
  selfInfo: number;
  code: string;
  length: number;
};

export type Analysis = {
  method: Method;
  total: number;
  symbols: SymbolResult[];
  /** Entropy in bits per symbol. */
  H: number;
  /** Average code length in bits per symbol. */
  L: number;
  /** H / L, between 0 and 1. */
  efficiency: number;
  /** 1 - H / L. */
  redundancy: number;
  /** True when every code length equals -log2 p exactly, so H = L. */
  isOptimalExactly: boolean;
  tree: TreeNode;
};

export function validateCounts(counts: readonly number[]): void {
  if (counts.length < 2) throw new RangeError("Need at least two symbols.");
  for (const c of counts) {
    if (!Number.isInteger(c) || c < MIN_COUNT || c > MAX_COUNT) {
      throw new RangeError(`Each count must be a whole number from ${MIN_COUNT} to ${MAX_COUNT}.`);
    }
  }
}

/**
 * Huffman tree. Repeatedly takes the two lightest nodes; on equal weight the node
 * created first is taken first (leaves are created in symbol order, before any
 * merged node). The first node taken becomes the 1-branch, the second the 0-branch.
 */
export function huffmanTree(counts: readonly number[]): TreeNode {
  type Item = { node: TreeNode; order: number };
  const pool: Item[] = counts.map((weight, symbol) => ({ node: { weight, symbol }, order: symbol }));
  let nextOrder = counts.length;
  const takeLightest = (): Item => {
    let best = 0;
    for (let i = 1; i < pool.length; i++) {
      const a = pool[i];
      const b = pool[best];
      if (a.node.weight < b.node.weight || (a.node.weight === b.node.weight && a.order < b.order)) best = i;
    }
    return pool.splice(best, 1)[0];
  };
  while (pool.length > 1) {
    const first = takeLightest();
    const second = takeLightest();
    pool.push({
      node: { weight: first.node.weight + second.node.weight, children: [second.node, first.node] },
      order: nextOrder++,
    });
  }
  return pool[0].node;
}

/**
 * Shannon-Fano tree. Sorts by count, largest first (stable, so equal counts keep
 * symbol order), then splits where the two sums are closest, taking the earlier
 * split on a tie. The upper group is the 0-branch.
 */
export function shannonFanoTree(counts: readonly number[]): TreeNode {
  const order = counts.map((c, i) => i).sort((a, b) => counts[b] - counts[a] || a - b);
  const build = (group: number[]): TreeNode => {
    const weight = group.reduce((s, i) => s + counts[i], 0);
    if (group.length === 1) return { weight, symbol: group[0] };
    let running = 0;
    let bestSplit = 1;
    let bestDiff = Infinity;
    for (let k = 1; k < group.length; k++) {
      running += counts[group[k - 1]];
      const diff = Math.abs(weight - 2 * running);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestSplit = k;
      }
    }
    return { weight, children: [build(group.slice(0, bestSplit)), build(group.slice(bestSplit))] };
  };
  return build(order);
}

function codesFromTree(tree: TreeNode, n: number): string[] {
  const codes = new Array<string>(n).fill("");
  const walk = (node: TreeNode, prefix: string) => {
    if (node.children) {
      walk(node.children[0], prefix + "0");
      walk(node.children[1], prefix + "1");
    } else if (node.symbol !== undefined) {
      codes[node.symbol] = prefix;
    }
  };
  walk(tree, "");
  return codes;
}

export function analyse(counts: readonly number[], method: Method): Analysis {
  validateCounts(counts);
  const total = counts.reduce((s, c) => s + c, 0);
  const tree = method === "huffman" ? huffmanTree(counts) : shannonFanoTree(counts);
  const codes = codesFromTree(tree, counts.length);
  const symbols: SymbolResult[] = counts.map((count, index) => {
    const p = count / total;
    return { index, count, p, selfInfo: -Math.log2(p), code: codes[index], length: codes[index].length };
  });
  const H = symbols.reduce((s, x) => s + x.p * x.selfInfo, 0);
  const L = symbols.reduce((s, x) => s + x.p * x.length, 0);
  const efficiency = H / L;
  // Exact check on integers: length = -log2(count/total) <=> count * 2^length = total.
  const isOptimalExactly = symbols.every((s) => s.count * 2 ** s.length === total);
  return { method, total, symbols, H, L, efficiency, redundancy: 1 - efficiency, isOptimalExactly, tree };
}

export function isPrefixFree(codes: readonly string[]): boolean {
  for (let i = 0; i < codes.length; i++) {
    for (let j = 0; j < codes.length; j++) {
      if (i !== j && codes[j].startsWith(codes[i])) return false;
    }
  }
  return true;
}

export type LaidOutNode = {
  id: number;
  x: number;
  depth: number;
  weight: number;
  symbol?: number;
};

export type LaidOutEdge = { from: number; to: number; bit: "0" | "1" };

/**
 * Positions for drawing a tree: leaves get x = 0, 1, 2 ... from left to right,
 * each inner node sits midway above its children. depth = distance from the root.
 */
export function layoutTree(tree: TreeNode): { nodes: LaidOutNode[]; edges: LaidOutEdge[]; leafCount: number; maxDepth: number } {
  const nodes: LaidOutNode[] = [];
  const edges: LaidOutEdge[] = [];
  let nextLeafX = 0;
  let maxDepth = 0;
  const place = (node: TreeNode, depth: number): number => {
    const id = nodes.length;
    nodes.push({ id, x: 0, depth, weight: node.weight, symbol: node.symbol });
    maxDepth = Math.max(maxDepth, depth);
    if (node.children) {
      const left = place(node.children[0], depth + 1);
      const right = place(node.children[1], depth + 1);
      edges.push({ from: id, to: left, bit: "0" }, { from: id, to: right, bit: "1" });
      nodes[id].x = (nodes[left].x + nodes[right].x) / 2;
    } else {
      nodes[id].x = nextLeafX++;
    }
    return id;
  };
  place(tree, 0);
  return { nodes, edges, leafCount: nextLeafX, maxDepth };
}
