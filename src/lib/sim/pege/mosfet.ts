// Illustrative enhancement n-MOSFET square-law model, not a datasheet (guide 8.2).

export const MOSFET_DEFAULTS = { vt: 3, k: 0.5 }; // threshold voltage V, transconductance parameter A/V²

export function mosfetId(vgs: number, vds: number, p = MOSFET_DEFAULTS) {
  const vov = vgs - p.vt;
  if (vov <= 0 || vds <= 0) return 0;
  if (vds < vov) return p.k * (vov * vds - (vds * vds) / 2); // ohmic (triode) region
  return (p.k / 2) * vov * vov; // saturation
}

/**
 * VT from transfer readings in saturation: √Id is a straight line in Vgs that meets
 * zero at VT. Least-squares fit through points with current.
 */
export function estimateVt(points: { vgs: number; id: number }[]) {
  const pts = points.filter((p) => p.id > 0).map((p) => ({ x: p.vgs, y: Math.sqrt(p.id) }));
  if (pts.length < 2) return NaN;
  const n = pts.length;
  const sx = pts.reduce((s, p) => s + p.x, 0);
  const sy = pts.reduce((s, p) => s + p.y, 0);
  const sxx = pts.reduce((s, p) => s + p.x * p.x, 0);
  const sxy = pts.reduce((s, p) => s + p.x * p.y, 0);
  const slope = (n * sxy - sx * sy) / (n * sxx - sx * sx);
  const icpt = (sy - slope * sx) / n;
  return -icpt / slope;
}
