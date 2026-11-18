/** Home / All Listings — filters (city, type, condition, search) are kept in the URL query string. */
import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, qs } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import ListingCard from '../components/ListingCard.jsx';
import { EmptyState, ErrorState, PageLoader } from '../components/ui.jsx';
import { CLOTHING_TYPES, CONDITIONS, typeLabel } from '../lib/constants.js';

const PAGE_SIZE = 24;

export default function Home() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const city = params.get('city') || '';
  const type = params.get('type') || '';
  const condition = params.get('condition') || '';
  const search = params.get('search') || '';
  const page = Number(params.get('page')) || 1;

  const [searchInput, setSearchInput] = useState(search);
  const [state, setState] = useState({ loading: true, error: '', data: null });
  const [cities, setCities] = useState([]);

  useEffect(() => setSearchInput(search), [search]);

  const updateParam = useCallback(
    (key, value) => {
      const next = new URLSearchParams(params);
      if (value) next.set(key, value);
      else next.delete(key);
      if (key !== 'page') next.delete('page');
      setParams(next);
    },
    [params, setParams]
  );

  // Debounce the search box → URL.
  useEffect(() => {
    if (searchInput === search) return undefined;
    const t = setTimeout(() => updateParam('search', searchInput.trim()), 350);
    return () => clearTimeout(t);
  }, [searchInput, search, updateParam]);

  const load = useCallback(
    (signal) => {
      setState((s) => ({ ...s, loading: true, error: '' }));
      api
        .get(`/listings${qs({ city, type, condition, search, page, limit: PAGE_SIZE })}`, { signal })
        .then((data) => {
          setState({ loading: false, error: '', data });
          if (data.cities?.length) setCities(data.cities);
        })
        .catch((err) => {
          if (err.name !== 'AbortError') setState({ loading: false, error: err.message, data: null });
        });
    },
    [city, type, condition, search, page]
  );

  useEffect(() => {
    const ctrl = new AbortController();
    load(ctrl.signal);
    return () => ctrl.abort();
  }, [load]);

  const hasFilters = city || type || condition || search;
  const items = state.data?.items || [];

  return (
    <div>
      {/* Hero */}
      <section className="mb-6 overflow-hidden rounded-2xl bg-gradient-to-br from-brand-700 to-brand-900 px-5 py-8 text-white sm:px-10 sm:py-12">
        <h1 className="max-w-2xl text-2xl font-bold leading-tight sm:text-4xl">Swap, don&apos;t shop.</h1>
        <p className="mt-2 max-w-xl text-sm text-brand-100 sm:text-base">
          Trade clothes you no longer wear for pieces you&apos;ll love — with a built-in value check so every swap is fair.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          {user ? (
            <Link to="/dashboard/listings/new" className="btn bg-white text-brand-800 hover:bg-brand-50">
              + List an item
            </Link>
          ) : (
            <Link to="/register" className="btn bg-white text-brand-800 hover:bg-brand-50">
              Join and start swapping
            </Link>
          )}
        </div>
      </section>

      {/* Filters */}
      <section className="card mb-6 p-3 sm:p-4" aria-label="Filters">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto]">
          <div>
            <label htmlFor="search" className="sr-only">
              Search
            </label>
            <input
              id="search"
              type="search"
              className="input"
              placeholder="Search title, brand, area…"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              maxLength={80}
            />
          </div>
          <div>
            <label htmlFor="city" className="sr-only">
              City
            </label>
            <select id="city" className="input" value={city} onChange={(e) => updateParam('city', e.target.value)}>
              <option value="">All cities</option>
              {(cities.includes(city) || !city ? cities : [...cities, city]).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="type" className="sr-only">
              Clothing type
            </label>
            <select id="type" className="input" value={type} onChange={(e) => updateParam('type', e.target.value)}>
              <option value="">All types</option>
              {CLOTHING_TYPES.map((t) => (
                <option key={t} value={t}>
                  {typeLabel(t)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="condition" className="sr-only">
              Condition
            </label>
            <select id="condition" className="input" value={condition} onChange={(e) => updateParam('condition', e.target.value)}>
              <option value="">Any condition</option>
              {CONDITIONS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <button className="btn-secondary" onClick={() => setParams({})} disabled={!hasFilters}>
            Clear
          </button>
        </div>
      </section>

      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold text-gray-900">Available items</h2>
        {state.data && (
          <span className="text-sm text-gray-500" aria-live="polite">
            {state.data.total} {state.data.total === 1 ? 'item' : 'items'}
          </span>
        )}
      </div>

      {state.loading && !state.data ? (
        <PageLoader label="Loading listings…" />
      ) : state.error ? (
        <ErrorState message={state.error} onRetry={() => load()} />
      ) : items.length === 0 ? (
        <EmptyState
          icon="🔍"
          title={hasFilters ? 'No items match these filters' : 'No items listed yet'}
          action={
            hasFilters ? (
              <button className="btn-secondary" onClick={() => setParams({})}>
                Clear filters
              </button>
            ) : user ? (
              <Link to="/dashboard/listings/new" className="btn-primary">
                List the first item
              </Link>
            ) : null
          }
        >
          {hasFilters ? 'Try another city, type or condition.' : 'Be the first to list something to swap.'}
        </EmptyState>
      ) : (
        <>
          <div className={`grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 ${state.loading ? 'opacity-60' : ''}`}>
            {items.map((l) => (
              <ListingCard key={l._id} listing={l} />
            ))}
          </div>
          {state.data.pages > 1 && (
            <nav className="mt-6 flex items-center justify-center gap-3" aria-label="Pagination">
              <button className="btn-secondary" disabled={page <= 1} onClick={() => updateParam('page', String(page - 1))}>
                Previous
              </button>
              <span className="text-sm text-gray-600">
                Page {page} of {state.data.pages}
              </span>
              <button className="btn-secondary" disabled={page >= state.data.pages} onClick={() => updateParam('page', String(page + 1))}>
                Next
              </button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
