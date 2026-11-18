/** Small presentational building blocks used across pages. */
import { Link } from 'react-router-dom';

export function Spinner({ className = 'h-5 w-5' }) {
  return (
    <svg className={`animate-spin text-current ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" className="opacity-25" />
      <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function PageLoader({ label = 'Loading…' }) {
  return (
    <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-brand-700" role="status">
      <Spinner className="h-8 w-8" />
      <span className="text-sm text-gray-500">{label}</span>
    </div>
  );
}

export function EmptyState({ icon = '🧺', title, children, action }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 bg-white px-6 py-12 text-center">
      <div className="mb-3 text-4xl" aria-hidden="true">{icon}</div>
      <h3 className="text-base font-semibold text-gray-900">{title}</h3>
      {children && <p className="mt-1 max-w-md text-sm text-gray-500">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-red-200 bg-red-50 px-6 py-10 text-center" role="alert">
      <div className="mb-2 text-3xl" aria-hidden="true">⚠️</div>
      <p className="text-sm text-red-800">{message || 'Something went wrong.'}</p>
      {onRetry && (
        <button onClick={onRetry} className="btn-secondary mt-4">
          Try again
        </button>
      )}
    </div>
  );
}

const STATUS_STYLES = {
  Available: 'bg-brand-50 text-brand-800 ring-brand-200',
  Swapped: 'bg-violet-50 text-violet-800 ring-violet-200',
  Removed: 'bg-gray-100 text-gray-600 ring-gray-300',
  Pending: 'bg-amber-50 text-amber-800 ring-amber-200',
  Accepted: 'bg-sky-50 text-sky-800 ring-sky-200',
  Negotiating: 'bg-indigo-50 text-indigo-800 ring-indigo-200',
  Completed: 'bg-brand-50 text-brand-800 ring-brand-200',
  Rejected: 'bg-red-50 text-red-700 ring-red-200',
};

export function StatusBadge({ status }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${STATUS_STYLES[status] || STATUS_STYLES.Removed}`}>
      {status}
    </span>
  );
}

const VERDICT_STYLES = {
  'Fair Swap': { cls: 'bg-brand-50 text-brand-800 ring-brand-200', icon: '✓' },
  'Slightly Unbalanced': { cls: 'bg-amber-50 text-amber-800 ring-amber-200', icon: '≈' },
  Unbalanced: { cls: 'bg-red-50 text-red-700 ring-red-200', icon: '!' },
};

/** Verdict pill — always icon + text, never colour alone. */
export function VerdictBadge({ verdict, size = 'sm' }) {
  const v = VERDICT_STYLES[verdict] || VERDICT_STYLES['Slightly Unbalanced'];
  const sz = size === 'lg' ? 'px-3 py-1 text-sm' : 'px-2 py-0.5 text-xs';
  return (
    <span className={`inline-flex items-center gap-1 rounded-full font-semibold ring-1 ring-inset ${sz} ${v.cls}`}>
      <span aria-hidden="true">{v.icon}</span>
      {verdict}
    </span>
  );
}

/** Labelled form field with error message wiring (aria-invalid / aria-describedby). */
export function Field({ id, label, error, hint, children }) {
  return (
    <div>
      {label && (
        <label htmlFor={id} className="label">
          {label}
        </label>
      )}
      {children}
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-xs text-red-600">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1 text-xs text-gray-500">{hint}</p>
      ) : null}
    </div>
  );
}

export const inputProps = (id, error) => ({
  id,
  name: id,
  'aria-invalid': Boolean(error),
  'aria-describedby': error ? `${id}-error` : undefined,
  className: `input ${error ? 'input-error' : ''}`,
});

export function Avatar({ name = '?', size = 'h-10 w-10 text-sm' }) {
  const initials = name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-full bg-brand-100 font-semibold text-brand-800 ${size}`} aria-hidden="true">
      {initials}
    </span>
  );
}

export function BackLink({ to = '/', children = 'Back' }) {
  return (
    <Link to={to} className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-gray-600 hover:text-brand-700">
      <span aria-hidden="true">←</span> {children}
    </Link>
  );
}
