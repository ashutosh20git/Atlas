'use client';

import { useState } from 'react';
import type { Measure, StudioNumbers } from '@/lib/types';

const timed = (measure: Measure) => measure === 'watch_s' || measure === 'agent_watch_s' || measure === 'average_s';

/** A number the way people read it. Nothing measured is a dash, not a zero. */
export function show(measure: Measure, value: number | null) {
  if (value === null) return '–';
  if (!timed(measure)) return value.toLocaleString('en');
  if (value < 60) return `${value} s`;
  if (measure === 'average_s') return `${Math.floor(value / 60)} min ${value % 60} s`;
  return value < 3600 ? `${Math.round(value / 60)} min` : `${(value / 3600).toFixed(1)} h`;
}
function top(value: number, measure: Measure) {
  if (!value) return timed(measure) ? 60 : 4;
  const size = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 4, 5, 10].map(step => step * size).find(step => step >= value && (step >= 2 || timed(measure))) || value;
}
const date = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });

/** One bar for each day, one measure at a time. */
export function ActivityChart({ data, measures, names }: { data: StudioNumbers; measures: Measure[]; names: Record<string, string> }) {
  const [chosen, setChosen] = useState<Measure>('views');
  const [table, setTable] = useState(false);
  const [over, setOver] = useState<number | null>(null);
  const measure = measures.includes(chosen) ? chosen : 'views';
  const all = [...data.days].reverse();
  const n = all.length;
  const limit = top(Math.max(...all.map(day => day[measure] || 0)), measure);
  const [width, height, left, bottom] = [720, 200, 44, 24];
  const slot = (width - left) / n;
  const y = (value: number) => 8 + (height - bottom - 8) * (1 - value / limit);
  const every = Math.max(1, Math.round(n / 4));
  return <section className="chart-card">
    <header><div><h2>Last {n} days</h2><p className="muted">{names[measure]}: {show(measure, data.totals[measure])}</p></div>
      <div className="chips small" role="group" aria-label="Measure">{measures.map(key => <button type="button" key={key} className={`chip ${measure === key ? 'selected' : ''}`} aria-pressed={measure === key} onClick={() => setChosen(key)}>{names[key]}</button>)}</div></header>
    {table ? <div className="chart-table" tabIndex={0} role="group" aria-label={`${names[measure]} per day`}><table><thead><tr><th>Day</th><th>{names[measure]}</th></tr></thead><tbody>{data.days.map(day => <tr key={day.day}><td>{date(day.day)}</td><td>{show(measure, day[measure])}</td></tr>)}</tbody></table></div>
      : <div className="chart" onPointerLeave={() => setOver(null)}>
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${names[measure]} per day, ${show(measure, data.totals[measure])} ${measure === 'average_s' ? 'over all days' : 'in total'}`}>
          {[0, limit / 2, limit].map(value => <g key={value}><line x1={left} x2={width} y1={y(value)} y2={y(value)}/><text x={left - 8} y={y(value) + 4} textAnchor="end">{show(measure === 'average_s' ? 'watch_s' : measure, Math.round(value))}</text></g>)}
          {all.map((day, i) => {
            const value = day[measure] || 0;
            const [x, w, h] = [left + slot * i + slot * 0.2, slot * 0.6, height - bottom - y(value)];
            const r = Math.min(4, h, w / 2);
            const last = i === n - 1;
            return <g key={day.day} onPointerEnter={() => setOver(i)}>
              <rect className="hit" x={left + slot * i} y={0} width={slot} height={height - bottom}/>
              {value > 0 && <path className={over === null || over === i ? 'bar' : 'bar dim'} d={`M${x},${height - bottom}v${-(h - r)}q0,${-r} ${r},${-r}h${w - 2 * r}q${r},0 ${r},${r}v${h - r}z`}/>}
              {(n - 1 - i) % every === 0 && i >= every / 2 && <text x={left + slot * (i + 0.5)} y={height - 6} textAnchor={last ? 'end' : 'middle'} dx={last ? slot / 2 : 0}>{date(day.day)}</text>}
            </g>;
          })}
        </svg>
        {over !== null && all[over] && <div className="chart-tip" style={{ left: `clamp(60px, ${(left + slot * (over + 0.5)) / width * 100}%, calc(100% - 60px))` }}><strong>{show(measure, all[over][measure])}</strong><span>{date(all[over].day)}</span></div>}
      </div>}
    <button type="button" className="text-link" onClick={() => setTable(!table)}>{table ? 'Show chart' : 'Show as table'}</button>
  </section>;
}
