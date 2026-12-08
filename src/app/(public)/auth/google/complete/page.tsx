'use client';
import { invalidateWorkspaceSnapshot } from '@/lib/workspace-client-cache';
import { AccountHeading, AccountScreen } from '@/components/AccountScreen';
import { useEffect } from 'react';
import { afterSignInPath } from '@/lib/pending-invitation';
export default function GoogleCompletePage() {
  useEffect(() => { invalidateWorkspaceSnapshot(); window.location.replace(afterSignInPath()); }, []);
  return <AccountScreen><AccountHeading title="Signing in"><p role="status">Opening your farm…</p></AccountHeading></AccountScreen>;
}
