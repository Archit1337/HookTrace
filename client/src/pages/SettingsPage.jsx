import { AlignJustify, Database, Monitor, Moon, Rows3, Sun, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { PageHeader } from '../components/common/Brand.jsx';
import { ConfirmDialog } from '../components/common/Modal.jsx';
import { Button, cx, Field, Input, Section, SegmentedControl } from '../components/common/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { authApi, demoApi } from '../services/hooktrace.js';
import { countOf, formatDateTime } from '../utils/format.js';

export default function SettingsPage() {
  const { user, setUser } = useAuth();
  const { theme, setTheme, density, setDensity } = usePreferences();
  const toast = useToast();

  const [name, setName] = useState(user.name);
  const [savingName, setSavingName] = useState(false);
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '' });
  const [pwErrors, setPwErrors] = useState({});
  const [savingPw, setSavingPw] = useState(false);
  const [demoBusy, setDemoBusy] = useState(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const saveName = async (e) => {
    e.preventDefault();
    setSavingName(true);
    try {
      const { user: updated } = await authApi.updateProfile({ name: name.trim() });
      setUser(updated);
      toast.success('Profile updated');
    } catch (err) {
      toast.error('Could not update profile', err.message);
    } finally {
      setSavingName(false);
    }
  };

  const pwChecks = [
    { ok: passwords.newPassword.length >= 8, label: '8+ characters' },
    { ok: /[A-Za-z]/.test(passwords.newPassword), label: 'a letter' },
    { ok: /[0-9]/.test(passwords.newPassword), label: 'a number' },
  ];

  const savePassword = async (e) => {
    e.preventDefault();
    const next = {};
    if (!passwords.currentPassword) next.currentPassword = 'Enter your current password';
    if (!pwChecks.every((c) => c.ok)) next.newPassword = 'At least 8 characters, with a letter and a number';
    setPwErrors(next);
    if (Object.keys(next).length) return;
    setSavingPw(true);
    try {
      await authApi.changePassword(passwords);
      toast.success('Password changed');
      setPasswords({ currentPassword: '', newPassword: '' });
    } catch (err) {
      setPwErrors(err.code === 'WRONG_PASSWORD' ? { currentPassword: err.message } : { newPassword: err.message });
    } finally {
      setSavingPw(false);
    }
  };

  const demo = async (action) => {
    setDemoBusy(action);
    try {
      const result = action === 'seed' ? await demoApi.seed() : await demoApi.clear();
      toast.success(action === 'seed' ? 'Demo data loaded' : 'Demo data removed', `${countOf(result.endpoints, 'endpoint')} · ${countOf(result.events, 'event')}`);
    } catch (err) {
      toast.error('Demo data action failed', err.message);
    } finally {
      setDemoBusy(null);
      setConfirmClear(false);
    }
  };

  return (
    <div className="animate-fade-in">
      <PageHeader eyebrow={`Account · member since ${formatDateTime(user.createdAt).split(',')[0]}`} title="Settings" description="Your profile, security, appearance and demo data." />

      <div className="max-w-4xl space-y-4">
        <Section title="Profile" description="Your name appears in the sidebar and greeting.">
          <form onSubmit={saveName} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name" htmlFor="profile-name">
                <Input id="profile-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
              </Field>
              <Field label="Email" htmlFor="profile-email" hint="Email cannot be changed">
                <Input id="profile-email" value={user.email} disabled />
              </Field>
            </div>
            <div className="flex justify-end">
              <Button type="submit" variant="primary" size="sm" loading={savingName} disabled={name.trim() === user.name || name.trim().length < 2}>Save profile</Button>
            </div>
          </form>
        </Section>

        <Section title="Password" description="Hashed with bcrypt (cost 12); never stored or logged in plain text.">
          <form onSubmit={savePassword} className="space-y-4" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Current password" htmlFor="pw-current" error={pwErrors.currentPassword}>
                <Input id="pw-current" type="password" autoComplete="current-password" value={passwords.currentPassword} invalid={!!pwErrors.currentPassword} onChange={(e) => {
                    setPasswords({ ...passwords, currentPassword: e.target.value });
                    if (pwErrors.currentPassword) setPwErrors({ ...pwErrors, currentPassword: undefined });
                  }} />
              </Field>
              <Field label="New password" htmlFor="pw-new" error={pwErrors.newPassword}>
                <Input id="pw-new" type="password" autoComplete="new-password" value={passwords.newPassword} invalid={!!pwErrors.newPassword} onChange={(e) => {
                    setPasswords({ ...passwords, newPassword: e.target.value });
                    if (pwErrors.newPassword) setPwErrors({ ...pwErrors, newPassword: undefined });
                  }} />
              </Field>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex gap-3">
                {pwChecks.map((c) => (
                  <span key={c.label} className={cx('flex items-center gap-1.5 text-[12px]', c.ok ? 'text-ok' : 'text-faint')}>
                    <span className={cx('size-1.5 rounded-full', c.ok ? 'bg-ok' : 'bg-line-strong')} /> {c.label}
                  </span>
                ))}
              </div>
              <Button type="submit" variant="primary" size="sm" loading={savingPw}>Change password</Button>
            </div>
          </form>
        </Section>

        <Section title="Appearance" description="Saved in this browser. Shortcut: press T anywhere to switch theme.">
          <div className="space-y-5">
            <div>
              <div className="mb-2 text-[12.5px] font-medium">Theme</div>
              <div className="grid grid-cols-3 gap-2 sm:max-w-md">
                {[
                  { value: 'light', label: 'Paper', icon: Sun },
                  { value: 'dark', label: 'Graphite', icon: Moon },
                  { value: 'system', label: 'System', icon: Monitor },
                ].map((option) => (
                  <ThemeSwatch key={option.value} option={option} selected={theme === option.value} onSelect={() => setTheme(option.value)} />
                ))}
              </div>
            </div>
            <div>
              <div className="mb-2 text-[12.5px] font-medium">Table density</div>
              <SegmentedControl
                ariaLabel="Table density"
                value={density}
                onChange={setDensity}
                options={[
                  { value: 'comfortable', label: 'Comfortable', icon: Rows3 },
                  { value: 'compact', label: 'Compact', icon: AlignJustify },
                ]}
              />
            </div>
          </div>
        </Section>

        <Section title="Demo data" description="Sample endpoints and events for exploring HookTrace.">
          <div className="space-y-4">
            <p className="text-[13px] leading-relaxed text-muted">
              Loads 3 endpoints and 48 events spread over the last 7 days. Each attempt is produced by the real simulated processor, and everything is marked with a{' '}
              <span className="font-medium text-run">Demo</span> badge. Loading again replaces the previous demo set; your own endpoints are never touched.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="primary" onClick={() => demo('seed')} loading={demoBusy === 'seed'}><Database className="size-3.5" /> Load demo data</Button>
              <Button size="sm" variant="danger" onClick={() => setConfirmClear(true)}><Trash2 className="size-3.5" /> Remove demo data</Button>
            </div>
          </div>
        </Section>
      </div>

      <ConfirmDialog open={confirmClear} onClose={() => setConfirmClear(false)} onConfirm={() => demo('clear')} loading={demoBusy === 'clear'} title="Remove demo data?" confirmLabel="Remove">
        <p>All demo endpoints and their events will be deleted. Endpoints you created yourself are not affected.</p>
      </ConfirmDialog>
    </div>
  );
}

/** A miniature of the UI in each theme, used as a radio option. */
function ThemeSwatch({ option, selected, onSelect }) {
  const Icon = option.icon;
  const palette = {
    light: ['#f5f4f0', '#ffffff', '#e6e4dd', '#141518'],
    dark: ['#0b0c0e', '#121316', '#222429', '#ebecee'],
  };
  const [bg, panel, line, ink] = palette[option.value] ?? palette.light;
  const half = option.value === 'system';
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cx('cursor-pointer overflow-hidden rounded-[9px] border text-left transition-colors', selected ? 'border-fg shadow-[0_0_0_1px_var(--fg)]' : 'border-line-strong hover:border-faint')}
    >
      <div className="relative h-16" style={{ background: half ? `linear-gradient(90deg, ${palette.light[0]} 50%, ${palette.dark[0]} 50%)` : bg }}>
        <div className="absolute top-2.5 left-2.5 h-11 w-8 rounded-[4px]" style={{ background: half ? palette.light[1] : panel, border: `1px solid ${half ? palette.light[2] : line}` }} />
        <div className="absolute top-2.5 right-2.5 left-12 h-11 rounded-[4px] p-1.5" style={{ background: half ? palette.dark[1] : panel, border: `1px solid ${half ? palette.dark[2] : line}` }}>
          <div className="h-1 w-8 rounded-full" style={{ background: half ? palette.dark[3] : ink, opacity: 0.8 }} />
          <div className="mt-1 h-1 w-5 rounded-full" style={{ background: half ? palette.dark[3] : ink, opacity: 0.35 }} />
        </div>
      </div>
      <div className="flex items-center gap-1.5 border-t border-line px-2.5 py-1.5 text-[12px] font-medium">
        <Icon className="size-3.5 text-muted" /> {option.label}
      </div>
    </button>
  );
}
