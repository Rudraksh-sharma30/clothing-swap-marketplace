import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Avatar, BackLink, ErrorState, PageLoader, StatusBadge } from '../components/ui.jsx';
import { formatDate, formatValue, typeLabel } from '../lib/constants.js';

export default function ItemDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [state, setState] = useState({ loading: true, error: '', listing: null, breakdown: null });
  const [active, setActive] = useState(0);

  const load = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: '' }));
    api
      .get(`/listings/${id}`)
      .then((d) => setState({ loading: false, error: '', listing: d.listing, breakdown: d.valueBreakdown }))
      .catch((err) => setState({ loading: false, error: err.status === 404 || err.status === 400 ? 'This listing does not exist or was removed.' : err.message, listing: null }));
  }, [id]);

  useEffect(() => {
    setActive(0);
    load();
  }, [load]);

  if (state.loading) return <PageLoader label="Loading item…" />;
  if (state.error)
    return (
      <div className="mx-auto max-w-lg">
        <BackLink />
        <ErrorState message={state.error} onRetry={load} />
      </div>
    );

  const { listing, breakdown } = state;
  const owner = listing.owner || {};
  const isOwner = user && String(owner._id) === String(user._id);
  const available = listing.status === 'Available';

  let swapButton;
  if (!user) {
    swapButton = (
      <Link to="/login" state={{ from: `/swap/new/${listing._id}` }} className="btn-primary w-full sm:w-auto">
        Log in to request a swap
      </Link>
    );
  } else {
    const reason = isOwner ? 'This is your item' : !available ? `This item is ${listing.status.toLowerCase()}` : '';
    swapButton = (
      <div>
        <button
          className="btn-primary w-full sm:w-auto"
          disabled={Boolean(reason)}
          onClick={() => navigate(`/swap/new/${listing._id}`)}
          title={reason || 'Offer one of your items in exchange'}
        >
          ⇄ Request Swap
        </button>
        {reason && <p className="mt-2 text-xs text-gray-500">{reason} — you can&apos;t request a swap for it.</p>}
      </div>
    );
  }

  return (
    <div>
      <BackLink>All listings</BackLink>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-10">
        {/* Gallery */}
        <div>
          <div className="aspect-[4/5] overflow-hidden rounded-2xl bg-gray-100">
            <img src={listing.images[active]} alt={listing.title} className="h-full w-full object-cover" />
          </div>
          {listing.images.length > 1 && (
            <div className="mt-3 flex gap-2 overflow-x-auto">
              {listing.images.map((src, i) => (
                <button
                  key={src}
                  onClick={() => setActive(i)}
                  className={`h-16 w-16 shrink-0 overflow-hidden rounded-lg ring-2 ${i === active ? 'ring-brand-600' : 'ring-transparent'}`}
                  aria-label={`Show image ${i + 1}`}
                >
                  <img src={src} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Details */}
        <div className="flex flex-col gap-5">
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <StatusBadge status={listing.status} />
              <span className="text-sm text-gray-500">Listed {formatDate(listing.createdAt)}</span>
            </div>
            <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">{listing.title}</h1>
            <p className="mt-1 text-gray-600">{listing.brand}</p>
          </div>

          <div className="rounded-xl bg-brand-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-brand-800">Estimated swap value</p>
            <p className="text-3xl font-bold text-brand-900">{formatValue(listing.estimatedSwapValue)}</p>
            {breakdown && (
              <p className="mt-1 text-xs text-brand-800">
                {typeLabel(listing.clothingType)} base {formatValue(breakdown.base)} × {breakdown.brandTier} brand {breakdown.brandMultiplier} × {listing.condition}{' '}
                {breakdown.conditionFactor}
              </p>
            )}
          </div>

          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
            {[
              ['Type', typeLabel(listing.clothingType)],
              ['Size', listing.size],
              ['For', listing.gender],
              ['Condition', listing.condition],
              ['Brand', listing.brand],
              ['Location', `${listing.area}, ${listing.city}`],
            ].map(([k, v]) => (
              <div key={k} className="rounded-lg border border-gray-200 bg-white p-3">
                <dt className="text-xs text-gray-500">{k}</dt>
                <dd className="mt-0.5 font-medium text-gray-900">{v}</dd>
              </div>
            ))}
          </dl>

          {listing.description && (
            <div>
              <h2 className="mb-1 text-sm font-semibold text-gray-900">Description</h2>
              <p className="whitespace-pre-line text-sm leading-relaxed text-gray-700">{listing.description}</p>
            </div>
          )}

          {swapButton}

          {/* Owner */}
          <section className="card p-4" aria-label="Owner">
            <h2 className="mb-3 text-sm font-semibold text-gray-900">Listed by</h2>
            <div className="flex items-start gap-3">
              <Avatar name={owner.name} />
              <div className="min-w-0">
                <p className="font-semibold text-gray-900">
                  {owner.name} {isOwner && <span className="text-xs font-normal text-gray-500">(you)</span>}
                </p>
                <p className="text-sm text-gray-600">
                  📍 {owner.area}, {owner.city}
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  {owner.swapHistoryCount || 0} completed {owner.swapHistoryCount === 1 ? 'swap' : 'swaps'} · Member since {formatDate(owner.createdAt)}
                </p>
                {owner.bio && <p className="mt-2 text-sm italic text-gray-700">“{owner.bio}”</p>}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
