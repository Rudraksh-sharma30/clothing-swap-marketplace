import { Link } from 'react-router-dom';
import { formatValue, typeLabel } from '../lib/constants.js';
import { StatusBadge } from './ui.jsx';

/** Grid card for a listing. `showStatus` displays the status badge (dashboard use). */
export default function ListingCard({ listing, showStatus = false, footer }) {
  return (
    <article className="card group flex flex-col overflow-hidden transition-shadow hover:shadow-md">
      <Link to={`/listings/${listing._id}`} className="block">
        <div className="relative aspect-[4/5] overflow-hidden bg-gray-100">
          <img
            src={listing.images?.[0]}
            alt={listing.title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
          <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-xs font-semibold text-gray-800 shadow-sm">
            {listing.condition}
          </span>
          {showStatus && (
            <span className="absolute right-2 top-2">
              <StatusBadge status={listing.status} />
            </span>
          )}
        </div>
      </Link>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <div className="flex items-center justify-between gap-2 text-xs text-gray-500">
          <span className="truncate">
            {typeLabel(listing.clothingType)} · {listing.size}
          </span>
          <span className="shrink-0 font-semibold text-brand-700">{formatValue(listing.estimatedSwapValue)}</span>
        </div>
        <Link to={`/listings/${listing._id}`} className="line-clamp-2 text-sm font-semibold text-gray-900 hover:text-brand-700">
          {listing.title}
        </Link>
        <p className="mt-auto flex items-center gap-1 pt-1 text-xs text-gray-500">
          <span aria-hidden="true">📍</span>
          <span className="truncate">
            {listing.area}, {listing.city}
          </span>
        </p>
        {footer && <div className="mt-2 border-t border-gray-100 pt-2">{footer}</div>}
      </div>
    </article>
  );
}
