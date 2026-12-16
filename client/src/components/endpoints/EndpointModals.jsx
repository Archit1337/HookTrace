import { KeyRound, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useToast } from '../../context/ToastContext.jsx';
import { endpointsApi } from '../../services/hooktrace.js';
import { CopyButton } from '../common/CopyButton.jsx';
import { Modal } from '../common/Modal.jsx';
import { Button, cx, Field, Input, Toggle } from '../common/ui.jsx';

export const FAILURE_MODE_OPTIONS = [
  { value: 'none', label: 'Never fail', short: 'Healthy', hint: 'Valid payloads always succeed.' },
  { value: 'first_attempt', label: 'Fail first attempt', short: 'Fails once', hint: 'Returns 503 once; a replay then succeeds. Best for demos.' },
  { value: 'always', label: 'Always fail', short: 'Outage', hint: 'Every attempt returns 500, like a downstream outage.' },
  { value: 'random', label: 'Random failures', short: 'Flaky', hint: 'Fails at the configured rate, like a flaky dependency.' },
];

/** Radio cards for the simulated-processing mode. */
export function FailureModePicker({ value, onChange, name = 'failure-mode' }) {
  return (
    <div role="radiogroup" aria-label="Simulated processing" className="grid gap-2 sm:grid-cols-2">
      {FAILURE_MODE_OPTIONS.map((option) => {
        const checked = value === option.value;
        return (
          <label
            key={option.value}
            className={cx(
              'relative flex cursor-pointer gap-3 rounded-[8px] border p-3 transition-colors',
              checked ? 'border-fg/70 bg-subtle shadow-[0_0_0_1px_var(--fg)]' : 'border-line-strong hover:border-faint',
            )}
          >
            <input type="radio" name={name} value={option.value} checked={checked} onChange={() => onChange(option.value)} className="sr-only" />
            <span className={cx('mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border', checked ? 'border-fg' : 'border-line-strong')}>
              {checked && <span className="size-2 rounded-full bg-fg" />}
            </span>
            <span className="min-w-0">
              <span className="block text-[13px] font-medium">{option.label}</span>
              <span className="mt-0.5 block text-[12px] leading-snug text-muted">{option.hint}</span>
            </span>
          </label>
        );
      })}
    </div>
  );
}

/** Form for creating an endpoint. Calls onCreated({ endpoint, signingSecret }). */
export function CreateEndpointModal({ open, onClose, onCreated }) {
  const toast = useToast();
  const blank = { name: '', description: '', generateSecret: false, failureMode: 'none' };
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (form.name.trim().length < 2) {
      setErrors({ name: 'Name must be at least 2 characters' });
      return;
    }
    setSaving(true);
    try {
      const result = await endpointsApi.create({
        name: form.name.trim(),
        description: form.description.trim(),
        generateSecret: form.generateSecret,
        simulation: { failureMode: form.failureMode },
      });
      toast.success('Endpoint created', result.endpoint.url);
      setForm(blank);
      setErrors({});
      onCreated(result);
    } catch (err) {
      setErrors(Object.fromEntries((err.details ?? []).map((d) => [d.field, d.message])));
      toast.error('Could not create endpoint', err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="New endpoint"
      description="You'll get a unique URL that accepts POST requests with a JSON body."
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>Cancel</Button>
          <Button variant="primary" size="sm" type="submit" form="create-endpoint" loading={saving}>Create endpoint</Button>
        </>
      }
    >
      <form id="create-endpoint" onSubmit={submit} className="space-y-5" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="ep-name" error={errors.name} aside={<span className="font-mono text-[11px] text-faint">{form.name.length}/60</span>}>
            <Input id="ep-name" value={form.name} invalid={!!errors.name} onChange={(e) => {
                setForm({ ...form, name: e.target.value });
                if (errors.name) setErrors({ ...errors, name: undefined });
              }} placeholder="e.g. Razorpay payments" maxLength={60} />
          </Field>
          <Field label="Description" htmlFor="ep-desc" error={errors.description} hint="Optional">
            <Input id="ep-desc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={280} placeholder="What sends events here?" />
          </Field>
        </div>
        <Field label="Simulated processing" hint="HookTrace does not call real providers; this decides how its simulated processor behaves.">
          <FailureModePicker value={form.failureMode} onChange={(failureMode) => setForm({ ...form, failureMode })} name="create-mode" />
        </Field>
        <div className="flex items-start justify-between gap-4 rounded-[8px] border border-line bg-subtle/60 p-3">
          <div>
            <p className="flex items-center gap-2 text-[13px] font-medium"><KeyRound className="size-3.5" /> Require signed requests</p>
            <p className="mt-0.5 text-[12px] text-muted">Generates a secret; senders must include an HMAC-SHA256 signature or get 401.</p>
          </div>
          <Toggle checked={form.generateSecret} onChange={(v) => setForm({ ...form, generateSecret: v })} label="Generate signing secret" />
        </div>
      </form>
    </Modal>
  );
}

/** Shows a freshly generated signing secret. It is only ever shown once. */
export function SecretRevealModal({ secret, onClose }) {
  return (
    <Modal
      open={Boolean(secret)}
      onClose={onClose}
      title="Save your signing secret"
      description="Store it in your sender's configuration now."
      footer={<Button variant="primary" size="sm" onClick={onClose}>I&apos;ve saved it</Button>}
    >
      <div className="space-y-4">
        <div className="flex gap-2.5 rounded-[8px] border border-wait/30 bg-wait/[0.06] p-3 text-[12.5px] leading-relaxed">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-wait" />
          <span>This is the only time the secret is shown. HookTrace stores it encrypted (AES-256-GCM) and never returns it again. Rotate it if lost.</span>
        </div>
        <div className="flex items-center gap-2 rounded-[8px] border border-line bg-sunken p-3">
          <code className="flex-1 font-mono text-[13px] break-all">{secret}</code>
          <CopyButton value={secret ?? ''} label="Copy secret" showLabel />
        </div>
        <p className="text-[12px] text-muted">
          Sign each request with <code className="font-mono text-fg">X-HookTrace-Signature: sha256=HMAC_SHA256(secret, rawBody)</code>.
        </p>
      </div>
    </Modal>
  );
}
