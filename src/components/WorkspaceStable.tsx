'use client';

import { Fragment } from 'react';
import { Check, Map as MapIcon, SlidersHorizontal } from 'lucide-react';
import type { FarmMap } from '@/lib/farm-map-types';
import { completeFarmTask } from '@/app/(workspace)/team/actions';
import { completeCareItem } from '@/app/(workspace)/care/actions';
import { CareTaskForm } from './CareTaskForm';
import { OptimisticTaskRow, useOptimisticTaskStates } from './OptimisticTaskRow';
import { StableMap } from './StableMap';
import { StableCharts, StableSummary, type SummaryActivity } from './StableSummary';
import { WorkspaceLink } from './WorkspaceLink';

export type OverviewWork = {
  id: string;
  title: string;
  zoneId: string | null;
  key: string;
  expectedDue?: string;
  day?: number;
  done?: boolean;
};
export type OverviewHorse = { id: string; name: string };

export function WorkspaceStable({ map, manager, horses, work, recent, weekLabels, todayLabel, farmName }: {
  map: FarmMap | null;
  manager: boolean;
  horses: OverviewHorse[];
  work: OverviewWork[];
  recent: SummaryActivity[];
  weekLabels: string[];
  todayLabel: string;
  farmName: string;
}) {
  const states = useOptimisticTaskStates();
  const isComplete = (item: OverviewWork) => item.done || (states[item.key]?.change === 'complete' && states[item.key]?.saved);
  const openWork = work.filter(item => !isComplete(item));
  const justCompleted = work.filter(item => !item.done && isComplete(item));
  const finished = work.length - openWork.length;
  const week = weekLabels.map((label, day) => ({ label, count: openWork.filter(item => item.day === day).length }));
  const zones = map?.zones ?? [];
  const horseById = new Map(horses.map(horse => [horse.id, horse]));
  const byZone = new Map<string, OverviewWork[]>();
  for (const item of work) {
    if (!item.zoneId) continue;
    const bucket = byZone.get(item.zoneId) ?? [];
    bucket.push(item);
    byZone.set(item.zoneId, bucket);
  }
  const info = Object.fromEntries(zones.map(zone => {
    const items = byZone.get(zone.id) ?? [];
    const names = zone.horseIds.flatMap(id => horseById.get(id)?.name ?? []);
    return [zone.id, { horses: names.length, work: items.filter(item => !isComplete(item)).length, complete: items.length > 0 && items.every(isComplete), search: [...names, ...items.map(item => item.title)].join(' ') }];
  }));

  return <section className="stable-experience reference-canvas reference-workspace" aria-label="Farm workspace" data-configured={zones.length > 0}>
    <div className="reference-toolbar">
      <div className="reference-wordmark"><span className="stable-brand-mark" aria-hidden="true">R</span> Reinwell</div>
      <div className="reference-account">
        {manager && <WorkspaceLink href="/farm-map" className="reference-icon" aria-label={zones.length ? 'Edit map' : 'Set up map'} title={zones.length ? 'Edit map' : 'Set up map'}><SlidersHorizontal size={17} /></WorkspaceLink>}
        <div className="reference-profile"><span className="reference-avatar" aria-hidden="true">{farmName.split(' ').slice(0, 2).map(word => word[0]).join('')}</span><span><b>{farmName}</b><small>Active farm</small></span></div>
      </div>
    </div>
    <div className="stable-experience-grid">
      <div className="stable-map-column">
        {zones.length ? <StableMap zones={zones} info={info} imageUrl={map?.imageUrl} shareSelection>
          {zone => <div className="stable-zone-content">
            {zone.horseIds.length > 0 && <p className="stable-zone-notes">Last assigned: {zone.horseIds.map((id, index) => {
              const horse = horseById.get(id);
              return horse ? <Fragment key={id}>{index > 0 && ", "}<WorkspaceLink className="inline-block font-semibold text-gold underline-offset-4 hover:underline" href={`/horses/${id}`}>{horse.name}</WorkspaceLink></Fragment> : null;
            })}</p>}
            {(byZone.get(zone.id) ?? []).map(item => isComplete(item) ? <div key={item.key} className="stable-zone-work">
              <p>{item.title}</p><span className="stable-completion" role="status"><Check size={15} /> Completed</span>
            </div> : <OptimisticTaskRow key={item.key} taskKey={item.key} label={item.title} className="stable-zone-work">
              <p>{item.title}</p>
              <CareTaskForm action={item.expectedDue ? completeCareItem : completeFarmTask} optimistic="complete" completionDetails={Boolean(item.expectedDue)}>
                <input type="hidden" name="id" value={item.id} />
                {item.expectedDue && <input type="hidden" name="expectedDueDate" value={item.expectedDue} />}
                <button className="button-primary" aria-label={`Mark ${item.title} complete`}>Mark complete</button>
              </CareTaskForm>
            </OptimisticTaskRow>)}
            {!byZone.get(zone.id)?.length && <p className="stable-zone-notes">No care tasks in this location.</p>}
          </div>}
        </StableMap> : <div className="stable-map-unconfigured">
          <MapIcon size={22} aria-hidden="true" />
          <h3>{manager ? 'Add your first location' : 'Your farm map is being set up'}</h3>
          <p>{manager ? 'Place paddocks, stalls, and other zones on a layout, then link horses and work.' : 'You can view and complete your assigned work in My tasks.'}</p>
        </div>}
        <StableCharts work={{ open: openWork.length, complete: finished }} week={week} />
      </div>
      <StableSummary title={todayLabel} week={week} latestTask={openWork[0]?.title} work={{ open: openWork.length, complete: finished }} metrics={[
        { label: 'Active horses', value: horses.length, kind: 'horse', href: '/horses' },
        { label: 'Due today', value: week[0]?.count ?? 0, kind: 'due', href: '/care' },
        { label: 'Completed today', value: finished, kind: 'done' },
        { label: 'Work progress', value: work.length ? Math.round(finished / work.length * 100) : 0, kind: 'attention' },
      ]} activity={[
        ...justCompleted.map(item => ({ id: item.key, title: item.title, detail: 'Completed just now' })),
        ...work.filter(item => item.done).map(item => ({ id: item.key, title: item.title, detail: 'Completed today' })),
        ...recent,
      ]} />
    </div>
  </section>;
}
