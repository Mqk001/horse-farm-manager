'use client';
import { invalidateWorkspaceSnapshot } from '@/lib/workspace-client-cache';
import { GoogleSignIn } from '@/components/GoogleSignIn';
import { AccountHeading, AccountScreen } from '@/components/AccountScreen';
import { afterSignInPath } from '@/lib/pending-invitation';

import { FormEvent, MouseEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [resendMessage, setResendMessage] = useState('');
  const [verificationUrl, setVerificationUrl] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setLoading(true); setError('');
    const data = new FormData(event.currentTarget);
    try {
    const response = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: data.get('email'), password: data.get('password') }) });
    if (!response.ok) { const body = await response.json().catch(() => null); setError(body?.error ?? 'We could not sign you in. Please try again.'); setLoading(false); return; }
    invalidateWorkspaceSnapshot();
    router.push(afterSignInPath()); router.refresh();
    } catch { setError('We could not connect. Please try again.'); } finally { setLoading(false); }
  }

  async function resendVerification(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    const form = event.currentTarget.form;
    const email = form ? new FormData(form).get('email') : null;
    if (typeof email !== 'string' || !email) { setError('Enter your email address first.'); return; }
    setResendLoading(true); setResendMessage('');
    try {
    const response = await fetch('/api/auth/resend-verification', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) });
    const result = await response.json().catch(() => null);
    if (!response.ok) setError(result?.error ?? 'We could not send the verification email.');
    else { setResendMessage(process.env.NODE_ENV === 'development' && result?.verificationUrl ? 'Local verification link ready.' : 'If this account needs verification, we sent a new link.'); setVerificationUrl(process.env.NODE_ENV === 'development' ? result?.verificationUrl ?? '' : ''); }
    } catch { setError('We could not connect. Please try again.'); } finally { setResendLoading(false); }
  }

  return <AccountScreen>
    <AccountHeading title="Welcome back"><p>Sign in to continue to your stable workspace.</p></AccountHeading>
    <form onSubmit={submit} className="login-form">
      <label>Email address<input name="email" type="email" required autoComplete="email" placeholder="you@example.com" /></label>
      <label>Password<input name="password" type="password" required autoComplete="current-password" placeholder="Enter your password" /></label>
      {error && <p role="alert" className="form-error">{error}</p>}
      {process.env.NODE_ENV === 'development' && verificationUrl && <a href={verificationUrl} className="underline">Verify email locally</a>}
      {resendMessage && <p role="status" className="form-success">{resendMessage}</p>}
      <button className="button-primary login-submit" disabled={loading}>{loading ? 'Signing in…' : 'Sign in'}</button>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs text-muted">
        <Link href="/forgot-password" className="py-2 underline underline-offset-4">Forgot password?</Link>
        <button type="button" onClick={resendVerification} className="py-2 text-left underline underline-offset-4" disabled={resendLoading}>{resendLoading ? 'Sending verification email…' : 'Resend verification email'}</button>
      </div>
    </form>
    <GoogleSignIn />
    <p className="login-footer">New to Reinwell? <Link href="/signup" className="font-semibold text-gold underline underline-offset-4">Create an account</Link></p>
  </AccountScreen>;
}
