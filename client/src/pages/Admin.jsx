/** Admin Panel — analytics, users, listing moderation, swap monitoring & dispute resolution. */
import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, qs } from '../api/client.js';
import { useToast } from '../context/ToastContext.jsx';
import { ColumnChart, HBarChart } from '../components/Charts.jsx';
import { EmptyState, ErrorState, PageLoader, Spinner, StatusBadge, VerdictBadge } from '../components/ui.jsx';
import { formatDate, formatValue, typeLabel } from '../lib/constants.js';

const TABS = [
  ['analytics', 'Analytics'],
  ['users', 'Users'],
  ['listings', 'Listings'],
  ['swaps', 'Swap requests'],
];

function useLoad(path) {
  const [s, setS] = useState({ loading: true, error: '', data: null });
  const reload = useCallback(() => {
    setS((p) => ({ ...p, loading: true, error: '' }));
    return api
      .get(path)
      .then((data) => setS({ loading: false, error: '', data }))
      .catch((err) => setS({ loading: false, error: err.message, data: null }));
  }, [path]);
  useEffect(() => {
    reload();
  }, [reload]);
  return { ...s, reload };
}

export default function Admin() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(([k]) => k === params.get('tab')) ? params.get('tab') : 'analytics';

  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold text-gray-900">Admin panel</h1>
      <p className="mb-6 text-sm text-gray-600">Monitor the marketplace, moderate listings and resolve disputes.</p>
      <div className="-mx-4 mb-6 overflow-x-auto border-b border-gray-200 px-4 sm:mx-0 sm:px-0" role="tablist">
        <div className="flex min-w-max gap-1">
          {TABS.map(([key, label]) => (
            <button
              key={key}
              role="tab"
              aria-selected={tab === key}
              onClick={() => setParams({ tab: key })}
              className={`-mb-px border-b-2 px-3 py-2.5 text-sm font-medium ${
                tab === key ? 'border-brand-600 text-brand-800' : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {tab === 'analytics' && <Analytics />}
      {tab === 'users' && <Users />}
      {tab === 'listings' && <Listings />}
      {tab === 'swaps' && <Swaps />}
    </div>
  );
}

/* ------------------------------------------------------------------ Analytics */
function Analytics() {
  const s = useLoad('/admin/analytics');
  if (s.loading && !s.data) return <PageLoader label="Crunching numbers…" />;
  if (s.error) return <ErrorState message={s.error} onRetry={s.reload} />;
  const { totals, listingsByStatus, swapsByStatus, listingsByType, listingsByCity, swapRequestsLast14Days } = s.data;

  const tiles = [
    ['Users', totals.users, `${totals.admins} admin`],
    ['Listings', totals.listings, `${totals.availableListings} available`],
    ['Swap requests', totals.swapRequests, `${swapsByStatus.Pending} pending`],
    ['Completed swaps', totals.completedSwaps, `${listingsByStatus.Swapped} items swapped`],
    ['Open disputes', totals.openDisputes, totals.openDisputes ? 'needs attention' : 'all clear'],
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {tiles.map(([label, value, sub]) => (
          <div key={label} className="card p-4">
            <p className="text-xs font-medium text-gray-500">{label}</p>
            <p className="mt-1 text-3xl font-bold tabular-nums text-gray-900">{value}</p>
            <p className="mt-0.5 text-xs text-gray-500">{sub}</p>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <HBarChart title="Swap requests by status" rows={Object.entries(swapsByStatus).map(([label, count]) => ({ label, count }))} />
        <HBarChart title="Listings by status" rows={Object.entries(listingsByStatus).map(([label, count]) => ({ label, count }))} />
        <HBarChart title="Available listings by type" rows={listingsByType.map((r) => ({ ...r, label: typeLabel(r.label) }))} />
        <HBarChart title="Available listings by city" rows={listingsByCity} />
      </div>
      <ColumnChart title="New swap requests — last 14 days" points={swapRequestsLast14Days} />
    </div>
  );
}

/* ------------------------------------------------------------------ Users */
function Users() {
  const s = useLoad('/admin/users');
  const [q, setQ] = useState('');
  if (s.loading && !s.data) return <PageLoader label="Loading users…" />;
  if (s.error) return <ErrorState message={s.error} onRetry={s.reload} />;
  const term = q.trim().toLowerCase();
  const users = s.data.items.filter((u) => !term || `${u.name} ${u.email} ${u.city}`.toLowerCase().includes(term));

  return (
    <div>
      <input className="input mb-4 max-w-sm" type="search" placeholder="Search name, email, city…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search users" />
      {users.length === 0 ? (
        <EmptyState icon="👤" title="No users found" />
      ) : (
        <>
          {/* Cards on mobile */}
          <ul className="space-y-3 md:hidden">
            {users.map((u) => (
              <li key={u._id} className="card p-4 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-gray-900">{u.name}</p>
                    <p className="break-all text-gray-600">{u.email}</p>
                  </div>
                  {u.role === 'admin' && <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-800">admin</span>}
                </div>
                <p className="mt-2 text-xs text-gray-500">
                  {u.area}, {u.city} · {u.phone}
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  {u.listingCounts.Available} available · {u.listingCounts.Swapped} swapped · {u.swapHistoryCount} completed swaps · joined {formatDate(u.createdAt)}
                </p>
              </li>
            ))}
          </ul>
          {/* Table on desktop */}
          <div className="card hidden overflow-x-auto md:block">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-gray-200 bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  {['Name', 'Email', 'Phone', 'Location', 'Role', 'Listings', 'Swaps', 'Joined'].map((h) => (
                    <th key={h} className="px-4 py-3 font-semibold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {users.map((u) => (
                  <tr key={u._id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-medium text-gray-900">{u.name}</td>
                    <td className="px-4 py-3 text-gray-600">{u.email}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-gray-600">{u.phone}</td>
                    <td className="px-4 py-3 text-gray-600">
                      {u.area}, {u.city}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${u.role === 'admin' ? 'bg-violet-100 text-violet-800' : 'bg-gray-100 text-gray-700'}`}>{u.role}</span>
                    </td>
                    <td className="px-4 py-3 tabular-nums text-gray-600" title={`${u.listingCounts.Available} available, ${u.listingCounts.Swapped} swapped, ${u.listingCounts.Removed} removed`}>
                      {u.listingCounts.Available}/{u.listingCounts.total}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-gray-600">{u.swapHistoryCount}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-gray-600">{formatDate(u.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ Listings */
function Listings() {
  const [status, setStatus] = useState('');
  const s = useLoad(`/admin/listings${qs({ status })}`);
  const toast = useToast();
  const [busy, setBusy] = useState('');

  const remove = async (l) => {
    if (!window.confirm(`Remove “${l.title}” by ${l.owner?.name}? Open swap requests for it will be rejected.`)) return;
    setBusy(l._id);
    try {
      const d = await api.del(`/admin/listings/${l._id}`);
      toast.success(`Listing removed${d.closedSwapRequests ? ` · ${d.closedSwapRequests} open request(s) rejected` : ''}.`);
      s.reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy('');
    }
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <label htmlFor="lstatus" className="text-sm text-gray-600">
          Status
        </label>
        <select id="lstatus" className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All</option>
          <option>Available</option>
          <option>Swapped</option>
          <option>Removed</option>
        </select>
        {s.data && <span className="text-sm text-gray-500">{s.data.items.length} listings</span>}
      </div>
      {s.loading && !s.data ? (
        <PageLoader label="Loading listings…" />
      ) : s.error ? (
        <ErrorState message={s.error} onRetry={s.reload} />
      ) : s.data.items.length === 0 ? (
        <EmptyState icon="🧺" title="No listings with this status" />
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {s.data.items.map((l) => (
            <li key={l._id} className="card flex gap-3 p-3">
              <img src={l.images[0]} alt="" className="h-20 w-16 shrink-0 rounded-md object-cover" />
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex items-start justify-between gap-2">
                  <Link to={`/listings/${l._id}`} className="truncate text-sm font-semibold text-gray-900 hover:text-brand-700">
                    {l.title}
                  </Link>
                  <StatusBadge status={l.status} />
                </div>
                <p className="text-xs text-gray-500">
                  {typeLabel(l.clothingType)} · {l.condition} · {formatValue(l.estimatedSwapValue)}
                </p>
                <p className="truncate text-xs text-gray-500">
                  by {l.owner?.name} · {l.city} · {formatDate(l.createdAt)}
                </p>
                <div className="mt-auto pt-2">
                  {l.status === 'Available' && (
                    <button className="btn-secondary px-2 py-1 text-xs text-red-700" disabled={busy === l._id} onClick={() => remove(l)}>
                      {busy === l._id ? <Spinner className="h-3 w-3" /> : 'Remove listing'}
                    </button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ Swaps & disputes */
function Swaps() {
  const [filter, setFilter] = useState('');
  const query = filter === 'disputed' ? qs({ disputed: '1' }) : qs({ status: filter });
  const s = useLoad(`/admin/swaps${query}`);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <label htmlFor="sfilter" className="text-sm text-gray-600">
          Show
        </label>
        <select id="sfilter" className="input w-auto" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">All requests</option>
          <option value="disputed">Disputed</option>
          {['Pending', 'Accepted', 'Negotiating', 'Completed', 'Rejected'].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        {s.data && <span className="text-sm text-gray-500">{s.data.items.length} requests</span>}
      </div>
      {s.loading && !s.data ? (
        <PageLoader label="Loading swap requests…" />
      ) : s.error ? (
        <ErrorState message={s.error} onRetry={s.reload} />
      ) : s.data.items.length === 0 ? (
        <EmptyState icon="🔁" title="No swap requests match" />
      ) : (
        <ul className="space-y-3">
          {s.data.items.map((sw) => (
            <AdminSwapRow key={sw._id} swap={sw} onChange={s.reload} />
          ))}
        </ul>
      )}
    </div>
  );
}

function AdminSwapRow({ swap, onChange }) {
  const toast = useToast();
  const [resolution, setResolution] = useState('');
  const [busy, setBusy] = useState('');
  const d = swap.dispute || {};
  const openDispute = d.raised && !d.resolved;

  const resolve = async (action) => {
    if (resolution.trim().length < 5) return toast.error('Write a short resolution note (at least 5 characters).');
    setBusy(action);
    try {
      await api.put(`/admin/swaps/${swap._id}/resolve`, { action, resolution: resolution.trim() });
      toast.success('Dispute resolved.');
      onChange();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy('');
    }
  };

  return (
    <li className={`card p-4 ${openDispute ? 'border-amber-300 ring-1 ring-amber-200' : ''}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-gray-700">
          <span className="font-semibold text-gray-900">{swap.fromUser?.name}</span> → <span className="font-semibold text-gray-900">{swap.toUser?.name}</span>
        </p>
        <div className="flex items-center gap-2">
          {swap.comparison && <VerdictBadge verdict={swap.comparison.verdict} />}
          <StatusBadge status={swap.status} />
        </div>
      </div>
      <p className="mt-1 text-sm text-gray-600">
        <Link to={`/listings/${swap.offeredItem?._id}`} className="hover:underline">
          {swap.offeredItem?.title}
        </Link>{' '}
        ⇄{' '}
        <Link to={`/listings/${swap.requestedItem?._id}`} className="hover:underline">
          {swap.requestedItem?.title}
        </Link>
      </p>
      <p className="mt-1 text-xs text-gray-500">
        {swap.comparison?.detail} · created {formatDate(swap.createdAt)} · updated {formatDate(swap.updatedAt)}
      </p>
      {swap.notes && <p className="mt-1 text-xs italic text-gray-500">{swap.notes}</p>}
      {['Accepted', 'Negotiating', 'Completed'].includes(swap.status) && (
        <Link to={`/swaps/${swap._id}/chat`} className="mt-2 inline-block text-xs font-medium text-brand-700 hover:underline">
          View chat →
        </Link>
      )}

      {d.raised && (
        <div className={`mt-3 rounded-lg p-3 text-sm ${openDispute ? 'bg-amber-50' : 'bg-gray-50'}`}>
          <p className={openDispute ? 'text-amber-900' : 'text-gray-700'}>
            ⚠️ Dispute by {d.raisedBy?.name || 'a participant'} on {formatDate(d.raisedAt)}: “{d.reason}”
          </p>
          {d.resolved ? (
            <p className="mt-1 text-gray-700">✅ Resolved {formatDate(d.resolvedAt)}: “{d.resolution}”</p>
          ) : (
            <div className="mt-2 space-y-2">
              <label htmlFor={`res-${swap._id}`} className="sr-only">
                Resolution note
              </label>
              <textarea
                id={`res-${swap._id}`}
                className="input"
                rows={2}
                maxLength={500}
                placeholder="Resolution note shown to both users…"
                value={resolution}
                onChange={(e) => setResolution(e.target.value)}
              />
              <div className="flex flex-wrap gap-2">
                <button className="btn-primary px-3 py-1.5 text-xs" disabled={Boolean(busy)} onClick={() => resolve('dismiss')}>
                  {busy === 'dismiss' && <Spinner className="h-3 w-3" />} Resolve (keep swap)
                </button>
                {swap.status !== 'Completed' && (
                  <button className="btn-danger px-3 py-1.5 text-xs" disabled={Boolean(busy)} onClick={() => resolve('cancel')}>
                    {busy === 'cancel' && <Spinner className="h-3 w-3" />} Resolve &amp; cancel swap
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </li>
  );
}
