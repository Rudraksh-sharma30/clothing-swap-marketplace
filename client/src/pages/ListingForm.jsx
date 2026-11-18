/**
 * Create / edit a listing (multipart upload to POST/PUT /api/listings → Cloudinary).
 * Shows a live estimated swap value using the SAME shared calculator as the server.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { BackLink, ErrorState, Field, PageLoader, Spinner, inputProps } from '../components/ui.jsx';
import { CLOTHING_TYPES, CONDITIONS, GENDERS, formatValue, typeLabel } from '../lib/constants.js';
import { validateListing } from '../lib/validation.js';
import { computeItemValue } from '../../../shared/swapValue.js';

const MAX_IMAGES = 4;
const MAX_BYTES = 5 * 1024 * 1024;
const ACCEPT = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];

export default function ListingForm() {
  const { id } = useParams();
  const editing = Boolean(id);
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    title: '',
    description: '',
    clothingType: '',
    brand: '',
    size: '',
    gender: '',
    condition: '',
    city: user.city || '',
    area: user.area || '',
  });
  const [existing, setExisting] = useState([]); // URLs already on the listing (edit mode)
  const [files, setFiles] = useState([]); // { file, preview }
  const [errors, setErrors] = useState({});
  const [config, setConfig] = useState(null);
  const [load, setLoad] = useState({ loading: true, error: '' });
  const [saving, setSaving] = useState(false);

  // Load calculator config (+ listing when editing).
  useEffect(() => {
    let alive = true;
    const jobs = [api.get('/swap-value/config')];
    if (editing) jobs.push(api.get(`/listings/${id}`));
    Promise.all(jobs)
      .then(([c, l]) => {
        if (!alive) return;
        setConfig(c.config);
        if (l) {
          const L = l.listing;
          if (String(L.owner?._id) !== String(user._id)) throw new Error('You can only edit your own listings.');
          if (L.status !== 'Available') throw new Error(`This listing is ${L.status.toLowerCase()} and can no longer be edited.`);
          setForm({
            title: L.title,
            description: L.description || '',
            clothingType: L.clothingType,
            brand: L.brand,
            size: L.size,
            gender: L.gender,
            condition: L.condition,
            city: L.city,
            area: L.area,
          });
          setExisting(L.images);
        }
        setLoad({ loading: false, error: '' });
      })
      .catch((err) => alive && setLoad({ loading: false, error: err.message }));
    return () => {
      alive = false;
    };
  }, [editing, id, user._id]);

  // Revoke preview object URLs when the page unmounts.
  const filesRef = useRef(files);
  filesRef.current = files;
  useEffect(() => () => filesRef.current.forEach((f) => URL.revokeObjectURL(f.preview)), []);

  const estimate = useMemo(() => {
    if (!config || !form.clothingType || !form.condition || !form.brand.trim()) return null;
    return computeItemValue(form, config);
  }, [config, form]);

  const brandOptions = useMemo(() => (config ? Object.values(config.brandTiers).flatMap((t) => t.brands) : []), [config]);

  const onChange = (e) => {
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
    setErrors((er) => ({ ...er, [e.target.name]: undefined }));
  };

  const onFiles = (e) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = '';
    const room = MAX_IMAGES - existing.length - files.length;
    const valid = [];
    for (const file of picked) {
      if (!ACCEPT.includes(file.type)) toast.error(`${file.name}: only JPEG, PNG, WebP, GIF or AVIF images.`);
      else if (file.size > MAX_BYTES) toast.error(`${file.name}: images must be 5 MB or smaller.`);
      else valid.push(file);
    }
    if (valid.length > room) toast.error(`You can add at most ${MAX_IMAGES} photos.`);
    setFiles((prev) => [...prev, ...valid.slice(0, Math.max(room, 0)).map((file) => ({ file, preview: URL.createObjectURL(file) }))]);
    setErrors((er) => ({ ...er, images: undefined }));
  };

  const submit = async (e) => {
    e.preventDefault();
    const errs = validateListing(form, existing.length + files.length);
    setErrors(errs);
    if (Object.keys(errs).length) {
      toast.error('Please fix the highlighted fields.');
      return;
    }
    const fd = new FormData();
    Object.entries(form).forEach(([k, v]) => fd.append(k, v.trim()));
    files.forEach((f) => fd.append('images', f.file));
    if (editing) fd.append('keepImages', JSON.stringify(existing));

    setSaving(true);
    try {
      const d = editing ? await api.putForm(`/listings/${id}`, fd) : await api.postForm('/listings', fd);
      toast.success(editing ? 'Listing updated.' : 'Listing published!');
      navigate(`/listings/${d.listing._id}`);
    } catch (err) {
      setErrors(err.errors || {});
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (load.loading) return <PageLoader label="Loading form…" />;
  if (load.error)
    return (
      <div className="mx-auto max-w-lg">
        <BackLink to="/dashboard">Dashboard</BackLink>
        <ErrorState message={load.error} />
      </div>
    );

  const select = (id, label, options, fmt = (x) => x) => (
    <Field id={id} label={label} error={errors[id]}>
      <select {...inputProps(id, errors[id])} value={form[id]} onChange={onChange}>
        <option value="">Select…</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {fmt(o)}
          </option>
        ))}
      </select>
    </Field>
  );
  const text = (id, label, { hint, ...rest } = {}) => (
    <Field id={id} label={label} error={errors[id]} hint={hint}>
      <input {...inputProps(id, errors[id])} value={form[id]} onChange={onChange} {...rest} />
    </Field>
  );
  const totalImages = existing.length + files.length;

  return (
    <div className="mx-auto max-w-3xl">
      <BackLink to="/dashboard">Dashboard</BackLink>
      <h1 className="mb-6 text-2xl font-bold text-gray-900">{editing ? 'Edit listing' : 'List an item for swap'}</h1>

      <form onSubmit={submit} noValidate className="space-y-6">
        {/* Photos */}
        <section className="card p-5">
          <h2 className="text-sm font-semibold text-gray-900">Photos</h2>
          <p className="mb-3 text-xs text-gray-500">Up to {MAX_IMAGES} photos, 5 MB each. The first photo is the cover.</p>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
            {existing.map((url) => (
              <div key={url} className="relative aspect-square overflow-hidden rounded-lg bg-gray-100">
                <img src={url} alt="" className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={() => setExisting((x) => x.filter((u) => u !== url))}
                  className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-sm text-white"
                  aria-label="Remove photo"
                >
                  ×
                </button>
              </div>
            ))}
            {files.map((f) => (
              <div key={f.preview} className="relative aspect-square overflow-hidden rounded-lg bg-gray-100">
                <img src={f.preview} alt="" className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={() => {
                    URL.revokeObjectURL(f.preview);
                    setFiles((x) => x.filter((y) => y !== f));
                  }}
                  className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-sm text-white"
                  aria-label="Remove photo"
                >
                  ×
                </button>
              </div>
            ))}
            {totalImages < MAX_IMAGES && (
              <label
                className={`flex aspect-square cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed text-center text-xs ${
                  errors.images ? 'border-red-400 text-red-600' : 'border-gray-300 text-gray-500 hover:border-brand-500 hover:text-brand-700'
                }`}
              >
                <span className="text-2xl" aria-hidden="true">
                  📷
                </span>
                Add photo
                <input type="file" accept={ACCEPT.join(',')} multiple className="sr-only" onChange={onFiles} />
              </label>
            )}
          </div>
          {errors.images && <p className="mt-2 text-xs text-red-600">{errors.images}</p>}
        </section>

        {/* Details */}
        <section className="card grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
          <div className="sm:col-span-2">{text('title', 'Title', { placeholder: "e.g. Levi's Classic Trucker Denim Jacket", maxLength: 100 })}</div>
          {select('clothingType', 'Clothing type', CLOTHING_TYPES, typeLabel)}
          <Field id="brand" label="Brand" error={errors.brand} hint="Pick a known brand for the most accurate value.">
            <input {...inputProps('brand', errors.brand)} list="brand-list" value={form.brand} onChange={onChange} maxLength={50} />
            <datalist id="brand-list">
              {brandOptions.map((b) => (
                <option key={b} value={b} />
              ))}
            </datalist>
          </Field>
          {text('size', 'Size', { placeholder: 'M, UK 8, 32W x 32L…', maxLength: 30 })}
          {select('gender', 'For', GENDERS)}
          {select('condition', 'Condition', CONDITIONS)}
          <div className="hidden sm:block" />
          {text('city', 'City', { maxLength: 50 })}
          {text('area', 'Area / locality', { maxLength: 60 })}
          <div className="sm:col-span-2">
            <Field id="description" label="Description" error={errors.description} hint={`${form.description.length}/1000`}>
              <textarea
                {...inputProps('description', errors.description)}
                rows={4}
                maxLength={1000}
                value={form.description}
                onChange={onChange}
                placeholder="Fit, colour, how often it was worn, any defects…"
              />
            </Field>
          </div>
        </section>

        {/* Live value */}
        <section className="card flex flex-col gap-1 bg-brand-50 p-5" aria-live="polite">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-800">Estimated swap value</p>
          {estimate ? (
            <>
              <p className="text-3xl font-bold text-brand-900">{formatValue(estimate.value)}</p>
              <p className="text-xs text-brand-800">
                {typeLabel(form.clothingType)} base {formatValue(estimate.breakdown.base)} × {estimate.breakdown.brandTier === 'unlisted' ? 'unlisted brand' : `${estimate.breakdown.brandTier} brand`}{' '}
                {estimate.breakdown.brandMultiplier} × {form.condition} {estimate.breakdown.conditionFactor}
              </p>
            </>
          ) : (
            <p className="text-sm text-brand-800">Choose a type, brand and condition to see the value.</p>
          )}
        </section>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button type="button" className="btn-secondary" onClick={() => navigate(-1)}>
            Cancel
          </button>
          <button className="btn-primary" disabled={saving}>
            {saving && <Spinner className="h-4 w-4" />}
            {saving ? (files.length ? 'Uploading photos…' : 'Saving…') : editing ? 'Save changes' : 'Publish listing'}
          </button>
        </div>
      </form>
    </div>
  );
}
