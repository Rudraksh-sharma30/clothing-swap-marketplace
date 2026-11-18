/**
 * Side-by-side swap value comparison + verdict.
 * `data` is the GET /api/swap-value response (or a swap's `comparison` plus item objects).
 */
import { formatValue, typeLabel } from '../lib/constants.js';
import { VerdictBadge } from './ui.jsx';

function ItemValue({ label, item, value, highlight }) {
  const b = item?.breakdown;
  return (
    <div className={`flex-1 rounded-xl border p-3 sm:p-4 ${highlight ? 'border-brand-300 bg-brand-50/50' : 'border-gray-200 bg-white'}`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</p>
      <div className="mt-2 flex items-center gap-3">
        {item?.image && <img src={item.image} alt="" className="h-14 w-14 shrink-0 rounded-lg object-cover" />}
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-gray-900">{item?.title}</p>
          <p className="text-2xl font-bold text-gray-900">{formatValue(value)}</p>
        </div>
      </div>
      {b && (
        <p className="mt-2 text-xs leading-relaxed text-gray-500">
          {typeLabel(item.clothingType)} {formatValue(b.base)} × {item.brand} ({b.brandTier}) {b.brandMultiplier} × {item.condition} {b.conditionFactor}
        </p>
      )}
    </div>
  );
}

export default function ValueComparison({ data, compact = false, offeredLabel = 'You offer', requestedLabel = 'You receive' }) {
  if (!data) return null;
  const higher = Math.max(data.offeredValue, data.requestedValue);
  const pct = (v) => (higher ? Math.round((v / higher) * 100) : 0);

  const explain = {
    'Fair Swap': 'The two items are within 10% of each other in estimated value.',
    'Slightly Unbalanced': 'The values differ by 10–30%. Consider discussing an add-on in chat.',
    Unbalanced: 'The values differ by more than 30%. Make sure both sides are happy before confirming.',
  }[data.verdict];

  return (
    <section className="card p-4 sm:p-5" aria-label="Swap value comparison">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-gray-900">Swap value check</h2>
        <VerdictBadge verdict={data.verdict} size="lg" />
      </div>

      {!compact && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-stretch">
          <ItemValue label={offeredLabel} item={data.offered} value={data.offeredValue} />
          <div className="flex items-center justify-center text-xl text-gray-400" aria-hidden="true">
            ⇄
          </div>
          <ItemValue label={requestedLabel} item={data.requested} value={data.requestedValue} />
        </div>
      )}

      {/* Two bars on a shared scale (higher value = 100%). */}
      <div className="mt-4 space-y-2">
        {[
          ['Offered', data.offeredValue],
          ['Requested', data.requestedValue],
        ].map(([label, v]) => (
          <div key={label} className="flex items-center gap-3 text-xs">
            <span className="w-20 shrink-0 text-gray-600">{label}</span>
            <div className="h-3 flex-1 rounded-full bg-gray-100">
              <div className="h-3 rounded-full bg-brand-600" style={{ width: `${pct(v)}%` }} title={`${label}: ${formatValue(v)}`} />
            </div>
            <span className="w-16 shrink-0 text-right font-semibold text-gray-900">{formatValue(v)}</span>
          </div>
        ))}
      </div>

      <p className="mt-4 text-sm text-gray-700">
        <span className="font-semibold">{data.differencePercent.toFixed(1)}% difference</span> ({formatValue(data.difference)}). {explain}
      </p>
    </section>
  );
}
