'use client';

import { HorseAvatar } from '@/components/HorseAvatar';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { useState } from 'react';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CalendarDays, Clock3, MoreHorizontal, Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { LogRideModal } from '@/components/LogRideModal';
import { LogGroomingModal } from '@/components/LogGroomingModal';
import { DeleteHorseModal } from '@/components/DeleteHorseModal';
import type { HorseFields } from '@/components/HorseForm';

function formatDate(date: string) { return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }); }
function since(days: number | null) { return days === null || days === undefined ? 'Not recorded' : days === 0 ? 'Today' : days === 1 ? 'Yesterday' : `${days} days ago`; }

export function HorseDetailClient({ horse, daysSinceRide, daysSinceWash, rideOverdue, washOverdue, timeline, canManage }: {
  horse: HorseFields & { vetItems: { id: string; itemName: string; itemType: string; nextDueDate: string }[] };
  daysSinceRide: number | null;
  daysSinceWash: number | null;
  rideOverdue: boolean;
  washOverdue: boolean;
  timeline: ReactNode;
  canManage: boolean;
}) {
  const [modal, setModal] = useState<'ride' | 'groom' | 'delete' | null>(null);
  const router = useRouter();
  const search = useSearchParams();
  const [notice, setNotice] = useState('');
  const success = () => { setModal(null); setNotice('Activity saved.'); router.refresh(); };
  const activeCare = horse.vetItems;

  return (
    <main className="page-shell">
      {(notice || search.get("saved")) && <p role="status" className="form-success mb-5">{notice || "Horse profile saved."}</p>}
      <Breadcrumbs items={[{ label: 'Horses', href: '/horses' }, { label: horse.name }]} />

      <section className="premium-card mb-5 rounded-2xl !border-t-gold/55">
        <div className="flex flex-col gap-5 p-4 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3.5 sm:gap-5">
            <HorseAvatar id={horse.id} name={horse.name} photo={horse.photo} className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-line bg-control font-display text-3xl text-gold sm:h-24 sm:w-24 sm:rounded-2xl" />
            <div className="min-w-0">
              <h1 className="break-words font-display text-3xl sm:text-5xl">{horse.name}</h1>
              <p className="mt-1 break-words text-sm text-muted">{[horse.breed, horse.age !== null ? `${horse.age} years old` : null, horse.colorMarkings].filter(Boolean).join(' · ') || 'Horse profile'}</p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="rounded-full bg-control px-2.5 py-1 text-[11px] font-semibold capitalize text-muted">{horse.status.replaceAll('_', ' ').toLowerCase()}</span>
                {(rideOverdue || washOverdue) && <span className="rounded-full bg-danger-soft px-2.5 py-1 text-[11px] font-semibold text-danger">Needs attention</span>}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setModal('ride')} className="button-primary"><Plus aria-hidden="true" className="h-4 w-4" /> Log ride</button>
            <button onClick={() => setModal('groom')} className="button-secondary"><ShieldCheck aria-hidden="true" className="h-4 w-4" /> Log grooming</button>
            {canManage && <details className="relative"><summary aria-label="More actions" className="button-secondary cursor-pointer list-none px-3"><MoreHorizontal className="h-4 w-4" /></summary><div className="absolute right-0 z-20 mt-2 w-44 rounded-2xl border border-line bg-paper p-2 shadow-xl"><Link href={`/horses/${horse.id}/edit`} className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold hover:bg-control"><Pencil className="h-3.5 w-3.5" /> Edit profile</Link><button onClick={() => setModal('delete')} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-danger hover:bg-danger-soft"><Trash2 className="h-3.5 w-3.5" /> Delete horse</button></div></details>}
          </div>
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <section className="premium-card overflow-hidden rounded-2xl"><div className="border-b border-line px-4 py-4 sm:px-6"><h2 className="font-display text-2xl">Ride and grooming status</h2></div><div className="grid sm:grid-cols-2">
            <div className="border-b border-line p-4 sm:border-b-0 sm:border-r sm:p-6"><div className="flex items-center gap-2 text-xs font-semibold text-muted"><Clock3 aria-hidden="true" className="h-4 w-4 text-gold" /> Riding cadence</div><p className={`mt-3 font-display text-3xl ${rideOverdue ? 'text-danger' : ''}`}>{since(daysSinceRide)}</p><p className="mt-2 text-xs text-faint">Target: every {horse.rideIntervalDays} days</p></div>
            <div className="p-4 sm:p-6"><div className="flex items-center gap-2 text-xs font-semibold text-muted"><ShieldCheck aria-hidden="true" className="h-4 w-4 text-gold" /> Grooming cadence</div><p className={`mt-3 font-display text-3xl ${washOverdue ? 'text-danger' : ''}`}>{since(daysSinceWash)}</p><p className="mt-2 text-xs text-faint">Target: every {horse.washIntervalDays} days</p></div>
          </div></section>

          {timeline}
        </div>

        <div className="min-w-0 space-y-4">
          <section className="premium-card rounded-3xl p-6"><a href={`/horses/${horse.id}/care-history`} className="button-secondary mb-5">Export care history</a><div className="flex items-center justify-between"><div><p className="eyebrow">Profile</p><h2 className="mt-1 font-display text-2xl">Details</h2></div>{canManage && <Link href={`/horses/${horse.id}/edit`} className="text-xs font-bold text-gold">Edit</Link>}</div><dl className="mt-6 space-y-4 text-sm">{horse.breed && <div className="flex justify-between gap-4"><dt className="text-faint">Breed</dt><dd className="font-semibold">{horse.breed}</dd></div>}{horse.age !== null && <div className="flex justify-between gap-4"><dt className="text-faint">Age</dt><dd className="font-semibold">{horse.age} years</dd></div>}{horse.colorMarkings && <div className="flex justify-between gap-4"><dt className="text-faint">Color & markings</dt><dd className="text-right font-semibold">{horse.colorMarkings}</dd></div>}</dl>{horse.notes && <div className="mt-6 border-t border-line pt-5"><p className="text-[10px] font-bold uppercase tracking-wider text-faint">Notes</p><p className="mt-2 text-sm leading-6 text-muted">{horse.notes}</p></div>}</section>

          <section className="premium-card overflow-hidden rounded-2xl"><div className="flex items-center justify-between border-b border-line px-4 py-4 sm:px-6"><h2 className="font-display text-2xl">Scheduled care</h2><CalendarDays aria-hidden="true" className="h-5 w-5 text-gold" /></div>{activeCare.length ? <div className="divide-y divide-line">{activeCare.map(item => <div key={item.id} className="flex items-center justify-between gap-4 px-4 py-4 sm:px-6"><div className="min-w-0"><p className="break-words text-sm font-semibold">{item.itemName}</p><p className="mt-1 text-xs lowercase text-faint">{item.itemType.replaceAll('_', ' ')}</p></div><time dateTime={item.nextDueDate} className="shrink-0 whitespace-nowrap text-xs text-muted">{formatDate(item.nextDueDate)}</time></div>)}</div> : <p className="px-6 py-10 text-center text-sm text-faint">No care scheduled.</p>}<Link href={`/care?horseId=${horse.id}`} className="flex items-center justify-center border-t border-line px-6 py-4 text-xs font-bold text-gold hover:bg-control">{canManage ? 'Manage care schedule' : 'View care schedule'}</Link></section>
        </div>
      </div>

      {modal === 'ride' && <LogRideModal horseId={horse.id} horseName={horse.name} onClose={() => setModal(null)} onSuccess={success} />}
      {modal === 'groom' && <LogGroomingModal horseId={horse.id} horseName={horse.name} onClose={() => setModal(null)} onSuccess={success} />}
      {canManage && modal === 'delete' && <DeleteHorseModal horseId={horse.id} horseName={horse.name} onClose={() => setModal(null)} />}
    </main>
  );
}
