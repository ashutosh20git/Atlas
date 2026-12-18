// Line plot in SVG for the PEGE simulators. Series differ by dash pattern and weight as well
// as colour, and every plot has a written legend; the simulator's text summary gives the numbers.

export type Series = { label: string; points: [number, number][]; style?: "main" | "dashed" | "thin"; step?: boolean };
export type Marker = { x: number; y: number; label: string };

const STYLE = {
  main: { stroke: "var(--color-accent)", width: 2.5, dash: undefined },
  dashed: { stroke: "var(--color-muted)", width: 1.5, dash: "6 5" },
  thin: { stroke: "var(--color-ink)", width: 1.25, dash: "2 4" },
} as const;

function ticks(lo: number, hi: number, count = 5) {
  const span = hi - lo || 1;
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= count + 0.5) ?? raw;
  const out: number[] = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi + 1e-9; t += step) out.push(Number(t.toFixed(10)));
  return out;
}

export function Plot({
  title,
  series,
  x,
  y,
  markers = [],
  xTickFormat = (v: number) => String(v),
  height = 260,
}: {
  title: string;
  series: Series[];
  x: { label: string; min: number; max: number; ticks?: number[] };
  y: { label: string; min: number; max: number };
  markers?: Marker[];
  xTickFormat?: (v: number) => string;
  height?: number;
}) {
  const W = 640;
  const H = height;
  const m = { l: 56, r: 16, t: 14, b: 48 };
  const px = (v: number) => m.l + ((v - x.min) / (x.max - x.min || 1)) * (W - m.l - m.r);
  const py = (v: number) => H - m.b - ((v - y.min) / (y.max - y.min || 1)) * (H - m.t - m.b);
  const xt = x.ticks ?? ticks(x.min, x.max);
  const yt = ticks(y.min, y.max);
  const path = (s: Series) => {
    let d = "";
    s.points.forEach(([a, b], i) => {
      const X = px(a).toFixed(1);
      const Y = py(Math.min(y.max, Math.max(y.min, b))).toFixed(1);
      if (i === 0) d += `M${X},${Y}`;
      else if (s.step) d += `H${X}V${Y}`;
      else d += `L${X},${Y}`;
    });
    return d;
  };
  return (
    <figure className="mt-4">
      <div className="overflow-x-auto" role="region" aria-label={`${title} (scrolls sideways on small screens)`} tabIndex={0}>
        <svg viewBox={`0 0 ${W} ${H}`} className="block min-w-[520px] w-full" role="img" aria-label={title}>
          {yt.map((t) => (
            <g key={`y${t}`}>
              <line x1={m.l} x2={W - m.r} y1={py(t)} y2={py(t)} stroke="var(--color-line)" />
              <text x={m.l - 8} y={py(t) + 5} textAnchor="end" fontSize="14" fill="var(--color-muted)">{t}</text>
            </g>
          ))}
          {xt.map((t) => (
            <g key={`x${t}`}>
              <line x1={px(t)} x2={px(t)} y1={m.t} y2={H - m.b} stroke="var(--color-line)" />
              <text x={px(t)} y={H - m.b + 20} textAnchor="middle" fontSize="14" fill="var(--color-muted)">{xTickFormat(t)}</text>
            </g>
          ))}
          {y.min < 0 && y.max > 0 ? <line x1={m.l} x2={W - m.r} y1={py(0)} y2={py(0)} stroke="var(--color-control)" /> : null}
          <text x={(m.l + W - m.r) / 2} y={H - 6} textAnchor="middle" fontSize="14" fill="var(--color-ink)">{x.label}</text>
          <text transform={`translate(16 ${(m.t + H - m.b) / 2}) rotate(-90)`} textAnchor="middle" fontSize="14" fill="var(--color-ink)">{y.label}</text>
          {series.map((s) => {
            const st = STYLE[s.style ?? "main"];
            return <path key={s.label} d={path(s)} fill="none" stroke={st.stroke} strokeWidth={st.width} strokeDasharray={st.dash} />;
          })}
          {markers.map((mk) => (
            <g key={mk.label}>
              <circle cx={px(mk.x)} cy={py(mk.y)} r="5" fill="var(--color-page)" stroke="var(--color-ink)" strokeWidth="2" />
              <text x={px(mk.x) + 9} y={py(mk.y) - 9} fontSize="14" fill="var(--color-ink)">{mk.label}</text>
            </g>
          ))}
        </svg>
      </div>
      <figcaption className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
        <span className="font-semibold text-ink">{title}.</span>
        {series.map((s) => (
          <span key={s.label} className="inline-flex items-center gap-2">
            <svg width="28" height="8" aria-hidden="true">
              <line x1="0" x2="28" y1="4" y2="4" stroke={STYLE[s.style ?? "main"].stroke} strokeWidth={STYLE[s.style ?? "main"].width} strokeDasharray={STYLE[s.style ?? "main"].dash} />
            </svg>
            {s.label}
            {s.style === "dashed" ? " (dashed)" : s.style === "thin" ? " (dotted)" : " (solid)"}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}
