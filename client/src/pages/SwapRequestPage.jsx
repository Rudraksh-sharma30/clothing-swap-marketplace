/**
 * Swap Request page: pick one of your Available items to offer for the target listing,
 * see the side-by-side value comparison + verdict (GET /api/swap-value), then confirm.
 */
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, qs } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import ValueComparison from '../components/ValueComparison.jsx';
import { BackLink, EmptyState, ErrorState, PageLoader, Spinner } from '../components/ui.jsx';
import { formatValue, typeLabel } from '../lib/constants.js';

export default function SwapRequestPage() {
  const { listingId } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [state, setState] = useState({ loading: true, error: '', target: null, mine: [] });
  const [selected, setSelected] = useState('');
  const [comparison, setComparison] = useState({ loading: false, error: '', data: null });
  const [submitting, setSubmitting] = useState(false);

  // Load the target listing + my available items.
  useEffect(() => {
    let alive = true;
    Promise.all([api.get(`/listings/${listingId}`), api.get('/listings/mine')])
      .then(([t, m]) => {
        if (!alive) return;
        const mine = m.items.filter((l) => l.status === 'Available');
        setState({ loading: false, error: '', target: t.listing, mine });
        if (mine.length === 1) setSelected(mine[0]._id);
      })
      .catch((err) => alive && setState({ loading: false, error: err.message, target: null, mine: [] }));
    return () => {
      alive = false;
    };
  }, [listingId]);

  // Fetch the value comparison whenever the offered item changes.
  useEffect(() => {
    if (!selected) {
      setComparison({ loading: false, error: '', data: null });
      return undefined;
    }
    const ctrl = new AbortController();
    setComparison((c) => ({ ...c, loading: true, error: '' }));
    api
      .get(`/swap-value${qs({ offeredId: selected, requestedId: listingId })}`, { signal: ctrl.signal })
      .then((data) => setComparison({ loading: false, error: '', data }))
      .catch((err) => err.name !== 'AbortError' && setComparison({ loading: false, error: err.message, data: null }));
    return () => ctrl.abort();
  }, [selected, listingId]);

  const submit = async () => {
    if (!selected) return;
    setSubmitting(true);
    try {
      await api.post('/swaps', { offeredItemId: selected, requestedItemId: listingId });
      toast.success('Swap request sent! You will be able to chat once it is accepted.');
      navigate('/dashboard?tab=outgoing');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (state.loading) return <PageLoader label="Preparing your swap…" />;
  if (state.error) return <ErrorState message={state.error} />;

  const { target, mine } = state;
  const isOwner = String(target.owner?._id) === String(user._id);
  if (isOwner || target.status !== 'Available') {
    return (
      <div className="mx-auto max-w-lg">
        <BackLink to={`/listings/${target._id}`}>Back to item</BackLink>
        <EmptyState icon="🚫" title={isOwner ? 'This is your own item' : 'This item is no longer available'}>
          {isOwner ? 'You cannot request a swap for an item you listed.' : 'It has already been swapped or removed.'}
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl">
      <BackLink to={`/listings/${target._id}`}>Back to item</BackLink>
      <h1 className="text-2xl font-bold text-gray-900">Request a swap</h1>
      <p className="mt-1 text-sm text-gray-600">
        Choose one of your items to offer in exchange for <span className="font-semibold">{target.title}</span> from {target.owner?.name}.
      </p>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1.2fr]">
        {/* Target item */}
        <div className="card flex gap-4 self-start p-4">
          <img src={target.images[0]} alt={target.title} className="h-28 w-24 shrink-0 rounded-lg object-cover" />
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">You want</p>
            <p className="font-semibold text-gray-900">{target.title}</p>
            <p className="text-sm text-gray-600">
              {typeLabel(target.clothingType)} · {target.size} · {target.condition}
            </p>
            <p className="mt-1 font-semibold text-brand-700">{formatValue(target.estimatedSwapValue)}</p>
          </div>
        </div>

        {/* My items */}
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-gray-900">Your available items</legend>
          {mine.length === 0 ? (
            <EmptyState
              icon="👕"
              title="You have no available items to offer"
              action={
                <Link to="/dashboard/listings/new" className="btn-primary">
                  + List an item
                </Link>
              }
            >
              List something first, then come back to request this swap.
            </EmptyState>
          ) : (
            <div className="grid max-h-96 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
              {mine.map((l) => (
                <label
                  key={l._id}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border p-2 transition-colors ${
                    selected === l._id ? 'border-brand-500 bg-brand-50 ring-2 ring-brand-200' : 'border-gray-200 bg-white hover:border-gray-300'
                  }`}
                >
                  <input type="radio" name="offered" value={l._id} checked={selected === l._id} onChange={() => setSelected(l._id)} className="sr-only" />
                  <img src={l.images[0]} alt="" className="h-14 w-12 shrink-0 rounded-md object-cover" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-gray-900">{l.title}</span>
                    <span className="block text-xs text-gray-500">
                      {l.condition} · {formatValue(l.estimatedSwapValue)}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          )}
        </fieldset>
      </div>

      {mine.length > 0 && (
        <div className="mt-6">
          {!selected ? (
            <p className="rounded-xl border border-dashed border-gray-300 bg-white p-6 text-center text-sm text-gray-500">
              Select an item above to see the value comparison.
            </p>
          ) : comparison.loading && !comparison.data ? (
            <PageLoader label="Calculating values…" />
          ) : comparison.error ? (
            <ErrorState message={comparison.error} />
          ) : (
            <div className={comparison.loading ? 'opacity-60' : ''}>
              <ValueComparison data={comparison.data} />
            </div>
          )}

          <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Link to={`/listings/${target._id}`} className="btn-secondary">
              Cancel
            </Link>
            <button className="btn-primary" disabled={!selected || submitting || comparison.loading || !comparison.data} onClick={submit}>
              {submitting && <Spinner className="h-4 w-4" />} Confirm &amp; send request
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
