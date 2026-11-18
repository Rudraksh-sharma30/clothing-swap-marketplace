import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Field, Spinner, inputProps } from '../components/ui.jsx';
import { validateProfile } from '../lib/validation.js';

const EMPTY = { name: '', email: '', password: '', confirmPassword: '', phone: '', city: '', area: '', bio: '' };

export default function Register() {
  const { register } = useAuth();
  const toast = useToast();
  const location = useLocation();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const onChange = (e) => {
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
    setErrors((er) => ({ ...er, [e.target.name]: undefined }));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    const errs = validateProfile(form, { requirePassword: true });
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSubmitting(true);
    try {
      const { confirmPassword: _ignored, ...payload } = form;
      // On success GuestOnlyRoute redirects (to state.from, else /dashboard).
      const user = await register({ ...payload, email: payload.email.trim() });
      toast.success(`Welcome to SwapMarket, ${user.name.split(' ')[0]}!`);
    } catch (err) {
      setFormError(err.message);
      setErrors(err.errors || {});
      setSubmitting(false);
    }
  };

  const f = (id, label, { hint, ...rest } = {}) => (
    <Field id={id} label={label} error={errors[id]} hint={hint}>
      <input {...inputProps(id, errors[id])} value={form[id]} onChange={onChange} {...rest} />
    </Field>
  );

  return (
    <div className="mx-auto w-full max-w-xl py-4 sm:py-8">
      <div className="card p-6 sm:p-8">
        <h1 className="text-2xl font-bold text-gray-900">Create your account</h1>
        <p className="mt-1 text-sm text-gray-600">List what you don&apos;t wear, swap for what you will.</p>

        {formError && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
            {formError}
          </div>
        )}

        <form onSubmit={onSubmit} noValidate className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">{f('name', 'Full name', { autoComplete: 'name' })}</div>
          <div className="sm:col-span-2">{f('email', 'Email', { type: 'email', autoComplete: 'email', placeholder: 'you@example.com' })}</div>
          {f('password', 'Password', { type: 'password', autoComplete: 'new-password', hint: 'At least 8 characters.' })}
          {f('confirmPassword', 'Confirm password', { type: 'password', autoComplete: 'new-password' })}
          <div className="sm:col-span-2">{f('phone', 'Phone', { type: 'tel', autoComplete: 'tel', placeholder: '+91 98200 11201' })}</div>
          {f('city', 'City', { autoComplete: 'address-level2', placeholder: 'Mumbai' })}
          {f('area', 'Area / locality', { placeholder: 'Andheri West' })}
          <div className="sm:col-span-2">
            <Field id="bio" label="Bio (optional)" error={errors.bio} hint={`${form.bio.length}/300`}>
              <textarea {...inputProps('bio', errors.bio)} rows={3} value={form.bio} onChange={onChange} placeholder="What's your style? What are you looking for?" />
            </Field>
          </div>
          <button type="submit" className="btn-primary sm:col-span-2" disabled={submitting}>
            {submitting && <Spinner className="h-4 w-4" />} {submitting ? 'Creating account…' : 'Create account'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-gray-600">
          Already have an account?{' '}
          <Link to="/login" state={location.state} className="font-semibold text-brand-700 hover:underline">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}
