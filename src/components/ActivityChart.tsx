'use client';

import { useState } from 'react';

export type Day = { day: string; views: number; watch_s: number; subscribers: number; agent_watch_s?: number };
type Metric = 'views' | 'watch_s' | 'subscribers' | 'agent_watch_s';
const names: Record<Metric, string> = { views: 'Views', watch_s: 'Watch time', subscribers: 'New subscribers', agent_watch_s: 'Watched by programs' };
const timed = (metric: Metric) => metric === 'watch_s' || metric === 'agent_watch_s';

function show(metric: Metric, value: number) {
  if (!timed(metric)) return value.toLocaleString('en');
  if (value < 60) return `${value} s`;
  return value < 3600 ? `${Math.round(value / 60)} min` : `${(value / 3600).toFixed(1)} h`;
}
function top(value: number, metric: Metric) {
  if (!value) return timed(metric) ? 60 : 4;
  const size = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 4, 5, 10].map(step => step * size).find(step => step >= value && (step >= 2 || timed(metric))) || value;
}
const date = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });

/** Bars for the last 28 days, one measure at a time. */
export function ActivityChart({ days }: { days: Day[] }) {
  const [metric, setMetric] = useState<Metric>('views');
  const [table, setTable] = useState(false);
  const [over, setOver] = useState<number | null>(null);
  const known = new Map(days.map(day => [day.day, day]));
  const all = Array.from({ length: 28 }, (_, i) => {
    const day = new Date(Date.now() - (27 - i) * 86_400_000).toISOString().slice(0, 10);
    return known.get(day) || { day, views: 0, watch_s: 0, subscribers: 0, agent_watch_s: 0 };
  });
  const total = all.reduce((sum, day) => sum + Number(day[metric] || 0), 0);
  // Most channels have never been played by a program.
  const shown = (Object.keys(names) as Metric[]).filter(key => key !== 'agent_watch_s' || all.some(day => day.agent_watch_s));
  const limit = top(Math.max(...all.map(day => Number(day[metric] || 0))), metric);
  const [width, height, left, bottom] = [720, 200, 44, 24];
  const slot = (width - left) / 28;
  const y = (value: number) => 8 + (height - bottom - 8) * (1 - value / limit);
  return <section className="chart-card">
    <header><div><h2>Last 28 days</h2><p className="muted">{names[metric]}: {show(metric, total)}</p></div>
      <div className="chips small" role="group" aria-label="Measure">{shown.map(key => <button type="button" key={key} className={`chip ${metric === key ? 'selected' : ''}`} aria-pressed={metric === key} onClick={() => setMetric(key)}>{names[key]}</button>)}</div></header>
    {table ? <div className="chart-table"><table><thead><tr><th>Day</th><th>{names[metric]}</th></tr></thead><tbody>{[...all].reverse().map(day => <tr key={day.day}><td>{date(day.day)}</td><td>{show(metric, Number(day[metric] || 0))}</td></tr>)}</tbody></table></div>
      : <div className="chart" onPointerLeave={() => setOver(null)}>
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${names[metric]} per day, ${show(metric, total)} in total`}>
          {[0, limit / 2, limit].map(value => <g key={value}><line x1={left} x2={width} y1={y(value)} y2={y(value)}/><text x={left - 8} y={y(value) + 4} textAnchor="end">{show(metric, Math.round(value))}</text></g>)}
          {all.map((day, i) => {
            const value = Number(day[metric] || 0);
            const [x, w, h] = [left + slot * i + slot * 0.2, slot * 0.6, height - bottom - y(value)];
            const r = Math.min(4, h);
            return <g key={day.day} onPointerEnter={() => setOver(i)}>
              <rect className="hit" x={left + slot * i} y={0} width={slot} height={height - bottom}/>
              {value > 0 && <path className={over === null || over === i ? 'bar' : 'bar dim'} d={`M${x},${height - bottom}v${-(h - r)}q0,${-r} ${r},${-r}h${w - 2 * r}q${r},0 ${r},${r}v${h - r}z`}/>}
              {i % 7 === 6 && <text x={left + slot * (i + 0.5)} y={height - 6} textAnchor={i === 27 ? 'end' : 'middle'} dx={i === 27 ? slot / 2 : 0}>{date(day.day)}</text>}
            </g>;
          })}
        </svg>
        {over !== null && <div className="chart-tip" style={{ left: `clamp(60px, ${(left + slot * (over + 0.5)) / width * 100}%, calc(100% - 60px))` }}><strong>{show(metric, Number(all[over][metric] || 0))}</strong><span>{date(all[over].day)}</span></div>}
      </div>}
    <button type="button" className="text-link" onClick={() => setTable(!table)}>{table ? 'Show chart' : 'Show as table'}</button>
  </section>;
}
