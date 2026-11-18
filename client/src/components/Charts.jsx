/**
 * Lightweight, dependency-free charts for the admin analytics.
 * Single-series → one hue, no legend; every bar carries a direct value label and a hover tooltip.
 */
import { useState } from 'react';

/** Horizontal bar chart: rows = [{ label, count }]. */
export function HBarChart({ title, rows, format = (v) => v }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <figure className="card p-4 sm:p-5">
      <figcaption className="mb-4 text-sm font-semibold text-gray-900">{title}</figcaption>
      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-gray-500">No data yet.</p>
      ) : (
        <ul className="space-y-2.5">
          {rows.map((r) => (
            <li key={r.label} className="group flex items-center gap-3 text-xs" title={`${r.label}: ${format(r.count)}`}>
              <span className="w-24 shrink-0 truncate text-gray-600 sm:w-28">{r.label}</span>
              <div className="relative h-4 flex-1">
                <div
                  className="h-4 rounded-r bg-brand-600 transition-opacity group-hover:opacity-80"
                  style={{ width: `${Math.max((r.count / max) * 100, r.count ? 2 : 0)}%` }}
                />
              </div>
              <span className="w-8 shrink-0 text-right font-semibold tabular-nums text-gray-900">{format(r.count)}</span>
            </li>
          ))}
        </ul>
      )}
    </figure>
  );
}

/** Vertical column chart for a daily series: points = [{ date, count }]. */
export function ColumnChart({ title, points }) {
  const [hover, setHover] = useState(null);
  const max = Math.max(1, ...points.map((p) => p.count));
  const total = points.reduce((a, p) => a + p.count, 0);
  const fmt = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const active = hover !== null ? points[hover] : null;

  return (
    <figure className="card p-4 sm:p-5">
      <figcaption className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-sm font-semibold text-gray-900">{title}</span>
        <span className="text-xs text-gray-500" aria-live="polite">
          {active ? `${fmt(active.date)}: ${active.count} ${active.count === 1 ? 'request' : 'requests'}` : `${total} in total`}
        </span>
      </figcaption>
      <div className="mt-3 flex h-36 items-end gap-[2px] border-b border-gray-200" onMouseLeave={() => setHover(null)}>
        {points.map((p, i) => (
          <div
            key={p.date}
            className="flex h-full flex-1 cursor-default items-end"
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            tabIndex={0}
            aria-label={`${fmt(p.date)}: ${p.count}`}
          >
            <div
              className={`w-full rounded-t ${hover === i ? 'bg-brand-800' : 'bg-brand-600'}`}
              style={{ height: `${(p.count / max) * 100}%`, minHeight: p.count ? 4 : 0 }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-gray-500">
        <span>{points[0] && fmt(points[0].date)}</span>
        <span>{points.at(-1) && fmt(points.at(-1).date)}</span>
      </div>
    </figure>
  );
}
