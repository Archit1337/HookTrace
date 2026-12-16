import { ArrowRight, Eye, EyeOff, Moon, Sun } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { Logo } from '../components/common/Brand.jsx';
import { TraceSpecimen } from '../components/common/TraceSpecimen.jsx';
import { Button, cx, Field, Input } from '../components/common/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

/*
 * Login and registration share one layout. Validation runs on the client for
 * instant feedback, but the server re-validates everything: client-side checks
 * are a convenience, never a security boundary.
 */

function AuthShell({ title, subtitle, children, footer }) {
  const { resolvedTheme, toggleTheme } = usePreferences();
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex flex-col px-6 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Link to="/" aria-label="HookTrace home"><Logo /></Link>
          <button onClick={toggleTheme} className="grid size-8 place-items-center rounded-[7px] text-muted hover:bg-subtle hover:text-fg" aria-label="Toggle theme">
            {resolvedTheme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>
        </div>
        <div className="flex flex-1 items-center justify-center py-12">
          <div className="w-full max-w-[360px] animate-rise">
            <h1 className="text-[26px] font-semibold tracking-[-0.03em]">{title}</h1>
            <p className="mt-1.5 text-[13.5px] text-muted">{subtitle}</p>
            <div className="mt-8">{children}</div>
            <p className="mt-6 text-[13px] text-muted">{footer}</p>
          </div>
        </div>
        <p className="font-mono text-[10.5px] text-faint">HookTrace · webhook monitoring &amp; replay</p>
      </div>

      <aside className="graph-paper relative hidden overflow-hidden border-l border-line bg-subtle lg:block">
        <div className="absolute inset-0 bg-gradient-to-br from-subtle via-subtle/80 to-transparent" />
        <div className="relative flex h-full flex-col justify-center px-12 py-16 xl:px-20">
          <div className="eyebrow mb-4">Capture · inspect · replay</div>
          <h2 className="max-w-lg font-display text-[34px] leading-[1.1] xl:text-[40px]">
            Every webhook, <em className="text-muted">accounted for.</em>
          </h2>
          <p className="mt-4 max-w-md text-[14px] leading-relaxed text-muted">
            See what arrived, exactly what was in it, why processing failed, and what happened when you replayed it.
          </p>
          <div className="mt-10 max-w-[520px]">
            <TraceSpecimen />
            <p className="mt-2 font-mono text-[10.5px] text-faint">Example trace with sample data</p>
          </div>
        </div>
      </aside>
    </div>
  );
}

function PasswordInput({ id, value, onChange, invalid, autoComplete }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input id={id} type={visible ? 'text' : 'password'} value={value} onChange={onChange} invalid={invalid} autoComplete={autoComplete} className="pr-10" />
      <button type="button" onClick={() => setVisible(!visible)} className="absolute inset-y-0 right-0 px-3 text-faint hover:text-fg" aria-label={visible ? 'Hide password' : 'Show password'}>
        {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

/** Maps server-side field errors ({ field, message }[]) onto form fields. */
function fieldErrorsFrom(error) {
  return Object.fromEntries((error?.details ?? []).map((d) => [d.field, d.message]));
}

function FormError({ message }) {
  if (!message) return null;
  return (
    <div role="alert" className="flex gap-2 rounded-[8px] border border-fail/30 bg-fail/[0.06] px-3 py-2.5 text-[13px] text-fail">
      <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-fail" />
      {message}
    </div>
  );
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  // Editing a field clears its error (and the form-level one), so a fixed field stops showing red.
  const update = (field, value) => {
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => (e[field] || e.form ? { ...e, [field]: undefined, form: undefined } : e));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const next = {};
    if (!/^\S+@\S+\.\S+$/.test(form.email)) next.email = 'Enter a valid email address';
    if (!form.password) next.password = 'Password is required';
    setErrors(next);
    if (Object.keys(next).length) return;

    setSubmitting(true);
    try {
      const user = await login(form);
      toast.success(`Welcome back, ${user.name.split(' ')[0]}`);
      navigate(location.state?.from?.pathname || '/dashboard', { replace: true });
    } catch (err) {
      setErrors({ form: err.message, ...fieldErrorsFrom(err) });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Log in"
      subtitle="Welcome back. Your endpoints kept listening."
      footer={<>New to HookTrace? <Link to="/register" className="font-medium text-fg underline-offset-4 hover:underline">Create an account</Link></>}
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormError message={errors.form} />
        <Field label="Email" htmlFor="email" error={errors.email}>
          <Input id="email" type="email" autoComplete="email" value={form.email} invalid={!!errors.email} onChange={(e) => update('email', e.target.value)} placeholder="you@company.com" />
        </Field>
        <Field label="Password" htmlFor="password" error={errors.password}>
          <PasswordInput id="password" autoComplete="current-password" value={form.password} invalid={!!errors.password} onChange={(e) => update('password', e.target.value)} />
        </Field>
        <Button type="submit" variant="primary" className="w-full" size="lg" loading={submitting}>
          Log in {!submitting && <ArrowRight className="size-4" />}
        </Button>
      </form>
    </AuthShell>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  // Editing a field clears its error (and the form-level one), so a fixed field stops showing red.
  const update = (field, value) => {
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => (e[field] || e.form ? { ...e, [field]: undefined, form: undefined } : e));
  };

  const checks = [
    { ok: form.password.length >= 8, label: '8+ characters' },
    { ok: /[A-Za-z]/.test(form.password), label: 'a letter' },
    { ok: /[0-9]/.test(form.password), label: 'a number' },
  ];
  const strength = checks.filter((c) => c.ok).length;

  const onSubmit = async (e) => {
    e.preventDefault();
    const next = {};
    if (form.name.trim().length < 2) next.name = 'Name must be at least 2 characters';
    if (!/^\S+@\S+\.\S+$/.test(form.email)) next.email = 'Enter a valid email address';
    if (!checks.every((c) => c.ok)) next.password = 'Password does not meet the requirements';
    setErrors(next);
    if (Object.keys(next).length) return;

    setSubmitting(true);
    try {
      await register(form);
      toast.success('Account created', 'Create an endpoint or load demo data to get started.');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setErrors({ form: err.message, ...fieldErrorsFrom(err) });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Create your account"
      subtitle="Start capturing webhooks in under a minute."
      footer={<>Already have an account? <Link to="/login" className="font-medium text-fg underline-offset-4 hover:underline">Log in</Link></>}
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormError message={errors.form} />
        <Field label="Name" htmlFor="name" error={errors.name}>
          <Input id="name" autoComplete="name" value={form.name} invalid={!!errors.name} onChange={(e) => update('name', e.target.value)} placeholder="Your full name" />
        </Field>
        <Field label="Email" htmlFor="email" error={errors.email}>
          <Input id="email" type="email" autoComplete="email" value={form.email} invalid={!!errors.email} onChange={(e) => update('email', e.target.value)} placeholder="you@company.com" />
        </Field>
        <Field label="Password" htmlFor="password" error={errors.password}>
          <PasswordInput id="password" autoComplete="new-password" value={form.password} invalid={!!errors.password} onChange={(e) => update('password', e.target.value)} />
          <div className="flex gap-1 pt-1" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <span key={i} className={cx('h-1 flex-1 rounded-full transition-colors', i < strength ? (strength === 3 ? 'bg-ok' : 'bg-wait') : 'bg-line')} />
            ))}
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1">
            {checks.map((c) => (
              <span key={c.label} className={cx('text-[12px] transition-colors', c.ok ? 'text-ok' : 'text-faint')}>
                {c.ok ? '✓' : '·'} {c.label}
              </span>
            ))}
          </div>
        </Field>
        <Button type="submit" variant="primary" className="w-full" size="lg" loading={submitting}>
          Create account {!submitting && <ArrowRight className="size-4" />}
        </Button>
      </form>
    </AuthShell>
  );
}
