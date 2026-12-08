'use client';
import { afterSignInPath } from '@/lib/pending-invitation';
import { AccountHeading, AccountScreen } from '@/components/AccountScreen';

import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';

export default function VerifyEmailPage() {
  return (
    <AccountScreen>
      <Suspense fallback={<AccountHeading title="Email verification"><p role="status">Loading verification…</p></AccountHeading>}>
        <VerificationContent />
      </Suspense>
    </AccountScreen>
  );
}

function VerificationContent() {
  const params = useSearchParams(); const router = useRouter();
  const token = params.get('token') ?? new URLSearchParams(typeof window === 'undefined' ? '' : window.location.hash.slice(1)).get('token');
  const hasVerified = useRef(false);
  const [message, setMessage] = useState('Verifying your email…');
  useEffect(() => {
    if (hasVerified.current) return;
    hasVerified.current = true;
    fetch('/api/auth/verify-email', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) }).then(async (response) => { if (!response.ok) { const body = await response.json().catch(() => null); throw new Error(body?.error ?? 'We could not verify this email. Please request a new link.'); } setMessage('Email verified. Redirecting to your dashboard…'); setTimeout(() => { router.push(afterSignInPath()); router.refresh(); }, 900); }).catch((error) => setMessage(error.message));
  }, [router, token]);
  return <>
    <AccountHeading title="Email verification"><p role="status">{message}</p></AccountHeading>
    <p className="login-footer"><Link href="/login" className="font-semibold text-gold underline underline-offset-4">Return to sign in</Link></p>
  </>;
}
