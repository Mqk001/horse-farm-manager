'use client';

import { useState, type FormEvent } from 'react';

export default function TeamForm() {
  const [invitationUrl, setInvitationUrl] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('STAFF');
  const [result, setResult] = useState<{ message: string; ok: boolean } | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setResult(null);
    try {
      const response = await fetch('/api/invitations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, role }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        setResult({ ok: false, message: body?.error ?? 'We could not send the invitation.' });
        return;
      }
      const localUrl: string = process.env.NODE_ENV === 'development' ? body?.invitationUrl ?? '' : '';
      setEmail('');
      setInvitationUrl(localUrl);
      setResult({ ok: true, message: localUrl ? 'Local invitation created.' : 'Invitation sent.' });
    } catch {
      setResult({ ok: false, message: 'We could not connect. Please try again.' });
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="reinwell-form mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <label>Email address<input value={email} onChange={event => setEmail(event.target.value)} type="email" required placeholder="teammate@example.com" /></label>
      <label>Role<select value={role} onChange={event => setRole(event.target.value)}><option value="STAFF">Staff</option><option value="MANAGER">Manager</option></select></label>
      {process.env.NODE_ENV === 'development' && invitationUrl && <a href={invitationUrl} className="text-sm text-gold underline sm:col-span-2">Open local test invitation</a>}
      {result && <p role={result.ok ? 'status' : 'alert'} className={`sm:col-span-2 ${result.ok ? 'form-success' : 'form-error'}`}>{result.message}</p>}
      <div className="sm:col-span-2">
        <button className="button-primary" disabled={loading}>{loading ? 'Sending invitation…' : 'Send invitation'}</button>
      </div>
    </form>
  );
}
