'use client';

import { FormEvent, useState, useEffect } from 'react';
import { readWorkspaceSnapshot, invalidateWorkspaceSnapshot, subscribeWorkspaceSnapshot } from '@/lib/workspace-client-cache';
import { AccountHeading, AccountScreen } from '@/components/AccountScreen';
import { useRouter } from 'next/navigation';

export default function OnboardingPage() {
  const router = useRouter(); const [name, setName] = useState(''); const [error, setError] = useState(''); const [loading, setLoading] = useState(false);
  const [farms, setFarms] = useState<{ id: string; name: string; role: string }[]>([]);
  const [activeFarmId, setActiveFarmId] = useState<string | null>(null);
  const [selectedFarmId, setSelectedFarmId] = useState<string | null>(null);
  const [fetching, setFetching] = useState(true);
  useEffect(() => {
    let stopped = false, latest = 0;
    const load = () => {
      const current = ++latest;
      readWorkspaceSnapshot().then(data => { if (!stopped && current === latest) { setFarms(data.farms); setActiveFarmId(data.farm?.id ?? null); setError(''); } })
        .catch(() => { if (!stopped && current === latest) { setFarms([]); setActiveFarmId(null); setError('Could not load your farms. Refresh to try again.'); } })
        .finally(() => { if (!stopped && current === latest) setFetching(false); });
    };
    load(); const unsubscribe = subscribeWorkspaceSnapshot(load);
    return () => { stopped = true; unsubscribe(); };
  }, []);

  async function selectFarm(farmId: string) {
    if (loading) return;
    setLoading(true); setSelectedFarmId(farmId); setError('');
    try {
      const response = await fetch('/api/farms/active', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ farmId }) });
      if (!response.ok) throw new Error('Could not select farm. Please try again.');
      invalidateWorkspaceSnapshot();
      router.push('/dashboard'); router.refresh();
    } catch (error) { setError(error instanceof TypeError ? 'Could not connect. Please try again.' : error instanceof Error ? error.message : 'Could not connect. Please try again.'); }
    finally { setLoading(false); }
  }
  async function submit(event: FormEvent) {
    event.preventDefault(); if (loading) return;
    setLoading(true); setError('');
    try {
      const response = await fetch('/api/farms', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? 'Could not create your farm.');
      invalidateWorkspaceSnapshot();
      router.push('/dashboard'); router.refresh();
    } catch (error) { setError(error instanceof TypeError ? 'Could not connect. Please try again.' : error instanceof Error ? error.message : 'Could not connect. Please try again.'); }
    finally { setLoading(false); }
  }
  return <AccountScreen topAligned>
    <AccountHeading title={fetching ? 'Your workspace' : farms.length ? 'Choose your farm' : 'Set up your farm'}>
      <p>{fetching ? 'Opening your farm workspace…' : farms.length ? 'Open a workspace to manage its horses and care.' : 'Create the farm workspace where your team will manage horses and care.'}</p>
    </AccountHeading>
    {fetching && <div className="mt-7 min-h-48 space-y-3" role="status"><span className="sr-only">Loading your farms…</span>{[0, 1].map(index => <div key={index} aria-hidden="true" className="h-20 rounded-2xl bg-control motion-safe:animate-pulse" />)}</div>}
    {farms.length > 0 && <nav aria-label="Your farms" className="mt-7 grid gap-3">
      {farms.map(farm => <button key={farm.id} type="button" disabled={loading} onClick={() => selectFarm(farm.id)} aria-label={`Open ${farm.name}, ${farm.role === 'STAFF' ? 'Staff' : farm.role === 'SUPER_ADMIN' ? 'Owner' : 'Manager'}${farm.id === activeFarmId ? ', current farm' : ''}`} className={`flex w-full items-center justify-between gap-4 rounded-xl border p-4 text-left transition-colors hover:border-gold/65 hover:bg-control disabled:cursor-wait ${farm.id === activeFarmId ? 'border-gold/60 bg-gold-soft' : 'border-line bg-canvas'}`}>
        <span className="min-w-0"><span className="block break-words text-base font-semibold text-ink">{farm.name}</span><span className="mt-1 block text-sm text-muted">{farm.role === 'STAFF' ? 'Staff' : farm.role === 'SUPER_ADMIN' ? 'Owner' : 'Manager'}{farm.id === activeFarmId ? ' · Current farm' : ''}</span></span>
        <span aria-hidden="true" className="shrink-0 text-sm text-gold">{loading && selectedFarmId === farm.id ? 'Opening…' : '→'}</span>
      </button>)}
    </nav>}
    {error && <p role="alert" className="form-error mt-4">{error}</p>}
    {!fetching && <details className={farms.length ? 'mt-8 border-t border-line pt-5' : 'mt-6'} open={farms.length === 0}>
      <summary className="cursor-pointer text-sm font-semibold text-ink">Create a new farm</summary>
      <form onSubmit={submit} className="login-form mt-5"><label>Farm name<input value={name} onChange={(event) => setName(event.target.value)} required minLength={2} maxLength={100} placeholder="Maple Ridge Farm" /></label><button className="button-primary login-submit" disabled={loading}>{loading && !selectedFarmId ? 'Creating farm…' : 'Create farm'}</button></form>
      <p className="login-footer">You’ll become the farm manager and can invite your team next.</p>
    </details>}
  </AccountScreen>;
}
