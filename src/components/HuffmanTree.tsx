import { layoutTree, type TreeNode } from "@/lib/sim/huffman";

const LETTERS = "ABCDEFGHIJKLMNOP";
const X_GAP = 76;
const Y_GAP = 84;
const PAD = 34;

/** The code tree as plain SVG: circles are joins with their total count, squares are symbols. */
export function HuffmanTree({ tree, title }: { tree: TreeNode; title: string }) {
  const { nodes, edges, leafCount, maxDepth } = layoutTree(tree);
  const width = (leafCount - 1) * X_GAP + PAD * 2;
  const height = maxDepth * Y_GAP + PAD * 2;
  const pos = (id: number) => ({ x: PAD + nodes[id].x * X_GAP, y: PAD + nodes[id].depth * Y_GAP });

  return (
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={title} className="h-auto w-full max-w-[460px]">
      {edges.map((e) => {
        const a = pos(e.from);
        const b = pos(e.to);
        const mx = (a.x + b.x) / 2 + (e.bit === "0" ? -9 : 9);
        const my = (a.y + b.y) / 2;
        return (
          <g key={`${e.from}-${e.to}`}>
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#8a949d" strokeWidth={1.25} />
            <rect x={mx - 7} y={my - 9} width={14} height={18} fill="#ffffff" />
            <text x={mx} y={my + 5} textAnchor="middle" fontSize={14} fill="#1c2227" fontFamily="var(--font-mono)">
              {e.bit}
            </text>
          </g>
        );
      })}
      {nodes.map((n) => {
        const { x, y } = pos(n.id);
        if (n.symbol === undefined) {
          return (
            <g key={n.id}>
              <circle cx={x} cy={y} r={18} fill="#ffffff" stroke="#1c2227" strokeWidth={1.25} />
              <text x={x} y={y + 5} textAnchor="middle" fontSize={14} fontWeight={600} fill="#1c2227">
                {n.weight}
              </text>
            </g>
          );
        }
        return (
          <g key={n.id}>
            <rect x={x - 22} y={y - 16} width={44} height={32} rx={3} fill="#ffffff" stroke="#1b4b8f" strokeWidth={1.5} />
            <text x={x} y={y + 5} textAnchor="middle" fontSize={14} fontWeight={600} fill="#1c2227">
              {LETTERS[n.symbol]} {n.weight}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
