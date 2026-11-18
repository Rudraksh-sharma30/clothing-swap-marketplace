/**
 * User Dashboard — tabs: My listings (CRUD), Incoming, Outgoing, Swap history, Profile.
 * The active tab lives in ?tab= so it survives reloads and can be linked to.
 */
import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import ListingCard from '../components/ListingCard.jsx';
import { EmptyState, ErrorState, Field, PageLoader, Spinner, StatusBadge, VerdictBadge, inputProps } from '../components/ui.jsx';
import { formatDate, formatValue } from '../lib/constants.js';
import { validateProfile } from '../lib/validation.js';

const TABS = [
  ['listings', 'My listings'],
  ['incoming', 'Incoming'],
  ['outgoing', 'Outgoing'],
  ['history', 'Swap history'],
  ['profile', 'Profile'],
];
const OPEN = ['Pending', 'Accepted', 'Negotiating'];

/** Generic loader hook: returns { loading, error, data, reload }. */
function useLoad(fn) {
  const [s, setS] = useState({ loading: true, error: '', data: null });
  const reload = useCallback(() => {
    setS((p) => ({ ...p, loading: true, error: '' }));
    return fn()
      .then((data) => setS({ loading: false, error: '', data }))
      .catch((err) => setS({ loading: false, error: err.message, data: null }));
  }, [fn]);
  useEffect(() => {
    reload();
  }, [reload]);
  return { ...s, reload };
}

export default function Dashboard() {
  const { user, refreshUser } = useAuth();
  const [params, setParams] = useSearchParams();

  // Refresh profile so swapHistoryCount reflects swaps completed since login.
  useEffect(() => {
    refreshUser().catch(() => {});
  }, [refreshUser]);

  const tab = TABS.some(([k]) => k === params.get('tab')) ? params.get('tab') : 'listings';

  const listings = useLoad(useCallback(() => api.get('/listings/mine').then((d) => d.items), []));
  const incoming = useLoad(useCallback(() => api.get('/swaps/incoming').then((d) => d.items), []));
  const outgoing = useLoad(useCallback(() => api.get('/swaps/outgoing').then((d) => d.items), []));

  const reloadAll = () => Promise.all([listings.reload(), incoming.reload(), outgoing.reload()]);

  const pendingIncoming = incoming.data?.filter((s) => s.status === 'Pending').length || 0;
  const counts = {
    listings: listings.data?.filter((l) => l.status === 'Available').length,
    incoming: pendingIncoming || undefined,
  };

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Hi, {user.name.split(' ')[0]} 👋</h1>
          <p className="text-sm text-gray-600">
            {user.swapHistoryCount || 0} completed {user.swapHistoryCount === 1 ? 'swap' : 'swaps'} · {user.area}, {user.city}
          </p>
        </div>
        <Link to="/dashboard/listings/new" className="btn-primary">
          + List an item
        </Link>
      </div>

      {/* Tabs — horizontally scrollable on small screens */}
      <div className="-mx-4 mb-6 overflow-x-auto border-b border-gray-200 px-4 sm:mx-0 sm:px-0" role="tablist">
        <div className="flex min-w-max gap-1">
          {TABS.map(([key, label]) => (
            <button
              key={key}
              role="tab"
              aria-selected={tab === key}
              onClick={() => setParams({ tab: key })}
              className={`-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${
                tab === key ? 'border-brand-600 text-brand-800' : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              {label}
              {counts[key] ? <span className="rounded-full bg-brand-100 px-1.5 text-xs text-brand-800">{counts[key]}</span> : null}
            </button>
          ))}
        </div>
      </div>

      {tab === 'listings' && <MyListings state={listings} onChange={reloadAll} />}
      {tab === 'incoming' && <SwapList state={incoming} direction="incoming" onChange={reloadAll} />}
      {tab === 'outgoing' && <SwapList state={outgoing} direction="outgoing" onChange={reloadAll} />}
      {tab === 'history' && <History incoming={incoming} outgoing={outgoing} />}
      {tab === 'profile' && <Profile />}
    </div>
  );
}

/* ------------------------------------------------------------------ My listings */
function MyListings({ state, onChange }) {
  const toast = useToast();
  const [deleting, setDeleting] = useState('');

  const remove = async (l) => {
    if (!window.confirm(`Remove “${l.title}”? Any open swap requests for it will be rejected.`)) return;
    setDeleting(l._id);
    try {
      await api.del(`/listings/${l._id}`);
      toast.success('Listing removed.');
      onChange();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeleting('');
    }
  };

  if (state.loading && !state.data) return <PageLoader label="Loading your listings…" />;
  if (state.error) return <ErrorState message={state.error} onRetry={state.reload} />;
  if (!state.data.length)
    return (
      <EmptyState
        icon="👚"
        title="You haven't listed anything yet"
        action={
          <Link to="/dashboard/listings/new" className="btn-primary">
            + List your first item
          </Link>
        }
      >
        Add clothes you no longer wear so others can offer swaps.
      </EmptyState>
    );

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
      {state.data.map((l) => (
        <ListingCard
          key={l._id}
          listing={l}
          showStatus
          footer={
            l.status === 'Available' ? (
              <div className="flex gap-2">
                <Link to={`/dashboard/listings/${l._id}/edit`} className="btn-secondary flex-1 px-2 py-1.5 text-xs">
                  Edit
                </Link>
                <button className="btn-secondary flex-1 px-2 py-1.5 text-xs text-red-700" disabled={deleting === l._id} onClick={() => remove(l)}>
                  {deleting === l._id ? <Spinner className="h-3 w-3" /> : 'Delete'}
                </button>
              </div>
            ) : (
              <p className="text-center text-xs text-gray-500">Swapped — kept in your history</p>
            )
          }
        />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ Swap rows */
function SwapRow({ swap, direction, onChange }) {
  const toast = useToast();
  const [busy, setBusy] = useState('');
  const incoming = direction === 'incoming';
  const other = incoming ? swap.fromUser : swap.toUser;
  const give = incoming ? swap.requestedItem : swap.offeredItem;
  const get = incoming ? swap.offeredItem : swap.requestedItem;

  const act = async (kind) => {
    setBusy(kind);
    try {
      await api.put(`/swaps/${swap._id}/${kind}`);
      toast.success(kind === 'accept' ? 'Accepted! Open the chat to agree on the details.' : incoming ? 'Request rejected.' : 'Request withdrawn.');
      await onChange();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy('');
    }
  };

  const Thumb = ({ item, label }) => (
    <Link to={`/listings/${item._id}`} className="flex min-w-0 flex-1 items-center gap-2">
      <img src={item.images?.[0]} alt="" className="h-14 w-12 shrink-0 rounded-md object-cover" />
      <div className="min-w-0">
        <p className="text-xs text-gray-500">{label}</p>
        <p className="truncate text-sm font-medium text-gray-900">{item.title}</p>
        <p className="text-xs text-gray-500">{formatValue(item.estimatedSwapValue)}</p>
      </div>
    </Link>
  );

  return (
    <li className="card p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-gray-700">
          {incoming ? 'From' : 'To'} <span className="font-semibold text-gray-900">{other?.name}</span>
          <span className="text-gray-400"> · {other?.city}</span>
        </p>
        <div className="flex items-center gap-2">
          {swap.comparison && <VerdictBadge verdict={swap.comparison.verdict} />}
          <StatusBadge status={swap.status} />
        </div>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Thumb item={give} label="You give" />
        <span className="hidden text-gray-400 sm:block" aria-hidden="true">
          ⇄
        </span>
        <Thumb item={get} label="You get" />
      </div>
      {swap.comparison && <p className="mt-2 text-xs text-gray-500">{swap.comparison.detail}</p>}
      {swap.notes && <p className="mt-1 text-xs italic text-gray-500">{swap.notes}</p>}

      <div className="mt-3 flex flex-wrap gap-2 border-t border-gray-100 pt-3">
        {incoming && swap.status === 'Pending' && (
          <>
            <button className="btn-primary px-3 py-1.5" disabled={Boolean(busy)} onClick={() => act('accept')}>
              {busy === 'accept' && <Spinner className="h-4 w-4" />} Accept
            </button>
            <button className="btn-secondary px-3 py-1.5 text-red-700" disabled={Boolean(busy)} onClick={() => act('reject')}>
              {busy === 'reject' && <Spinner className="h-4 w-4" />} Reject
            </button>
          </>
        )}
        {!incoming && swap.status === 'Pending' && (
          <>
            <span className="self-center text-xs text-gray-500">Waiting for {other?.name?.split(' ')[0]} to respond…</span>
            <button className="btn-ghost px-3 py-1.5 text-red-700" disabled={Boolean(busy)} onClick={() => act('reject')}>
              Withdraw
            </button>
          </>
        )}
        {['Accepted', 'Negotiating', 'Completed'].includes(swap.status) && (
          <Link to={`/swaps/${swap._id}/chat`} className={swap.status === 'Completed' ? 'btn-secondary px-3 py-1.5' : 'btn-primary px-3 py-1.5'}>
            💬 {swap.status === 'Completed' ? 'View chat' : 'Open chat'}
          </Link>
        )}
        <span className="ml-auto self-center text-xs text-gray-400">Updated {formatDate(swap.updatedAt)}</span>
      </div>
    </li>
  );
}

function SwapList({ state, direction, onChange }) {
  if (state.loading && !state.data) return <PageLoader label="Loading swap requests…" />;
  if (state.error) return <ErrorState message={state.error} onRetry={state.reload} />;
  // Rejected/Completed requests leave this list (Completed → Swap history; Rejected shown collapsed below).
  const open = state.data.filter((s) => OPEN.includes(s.status));
  const rejected = state.data.filter((s) => s.status === 'Rejected');

  return (
    <div className="space-y-6">
      {open.length === 0 ? (
        <EmptyState
          icon={direction === 'incoming' ? '📥' : '📤'}
          title={direction === 'incoming' ? 'No open incoming requests' : 'No open outgoing requests'}
          action={
            direction === 'outgoing' ? (
              <Link to="/" className="btn-primary">
                Browse items
              </Link>
            ) : null
          }
        >
          {direction === 'incoming' ? 'When someone offers a swap for your items, it shows up here.' : 'Find something you like and request a swap.'}
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {open.map((s) => (
            <SwapRow key={s._id} swap={s} direction={direction} onChange={onChange} />
          ))}
        </ul>
      )}
      {rejected.length > 0 && (
        <details className="rounded-xl border border-gray-200 bg-white p-4">
          <summary className="cursor-pointer text-sm font-medium text-gray-700">Rejected / withdrawn ({rejected.length})</summary>
          <ul className="mt-3 space-y-3">
            {rejected.map((s) => (
              <SwapRow key={s._id} swap={s} direction={direction} onChange={onChange} />
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ History */
function History({ incoming, outgoing }) {
  if ((incoming.loading && !incoming.data) || (outgoing.loading && !outgoing.data)) return <PageLoader label="Loading history…" />;
  if (incoming.error || outgoing.error) return <ErrorState message={incoming.error || outgoing.error} onRetry={() => (incoming.reload(), outgoing.reload())} />;
  const done = [
    ...incoming.data.filter((s) => s.status === 'Completed').map((s) => ({ s, dir: 'incoming' })),
    ...outgoing.data.filter((s) => s.status === 'Completed').map((s) => ({ s, dir: 'outgoing' })),
  ].sort((a, b) => new Date(b.s.completedAt || b.s.updatedAt) - new Date(a.s.completedAt || a.s.updatedAt));

  if (!done.length)
    return (
      <EmptyState icon="🏁" title="No completed swaps yet">
        Completed swaps appear here once both sides confirm the agreement.
      </EmptyState>
    );
  return (
    <ul className="space-y-3">
      {done.map(({ s, dir }) => (
        <SwapRow key={s._id} swap={s} direction={dir} onChange={() => {}} />
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------------ Profile */
function Profile() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({
    name: user.name,
    phone: user.phone,
    city: user.city,
    area: user.area,
    bio: user.bio || '',
    currentPassword: '',
    newPassword: '',
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const onChange = (e) => {
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
    setErrors((er) => ({ ...er, [e.target.name]: undefined }));
  };

  const save = async (e) => {
    e.preventDefault();
    const errs = validateProfile(form);
    if (form.newPassword) {
      if (form.newPassword.length < 8) errs.newPassword = 'New password must be at least 8 characters.';
      if (!form.currentPassword) errs.currentPassword = 'Enter your current password to change it.';
    }
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      const payload = { name: form.name, phone: form.phone, city: form.city, area: form.area, bio: form.bio };
      if (form.newPassword) Object.assign(payload, { currentPassword: form.currentPassword, newPassword: form.newPassword });
      const d = await api.put('/users/me', payload);
      setUser(d.user);
      setForm((f) => ({ ...f, currentPassword: '', newPassword: '' }));
      toast.success('Profile saved.');
    } catch (err) {
      setErrors(err.errors || {});
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const f = (id, label, props = {}) => (
    <Field id={id} label={label} error={errors[id]}>
      <input {...inputProps(id, errors[id])} value={form[id]} onChange={onChange} {...props} />
    </Field>
  );

  return (
    <form onSubmit={save} noValidate className="card max-w-2xl space-y-4 p-5 sm:p-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {f('name', 'Full name')}
        <Field id="email" label="Email">
          <input id="email" className="input bg-gray-50 text-gray-500" value={user.email} disabled />
        </Field>
        {f('phone', 'Phone', { type: 'tel' })}
        <div />
        {f('city', 'City')}
        {f('area', 'Area / locality')}
      </div>
      <Field id="bio" label="Bio" error={errors.bio}>
        <textarea {...inputProps('bio', errors.bio)} rows={3} value={form.bio} onChange={onChange} maxLength={300} />
      </Field>
      <fieldset className="rounded-lg border border-gray-200 p-4">
        <legend className="px-1 text-sm font-semibold text-gray-700">Change password (optional)</legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {f('currentPassword', 'Current password', { type: 'password', autoComplete: 'current-password' })}
          {f('newPassword', 'New password', { type: 'password', autoComplete: 'new-password' })}
        </div>
      </fieldset>
      <button className="btn-primary" disabled={saving}>
        {saving && <Spinner className="h-4 w-4" />} Save changes
      </button>
    </form>
  );
}
