'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Activity, CalendarDays, Check, ClipboardCheck, Fence, Grid2X2, MapPin, PanelLeft, RotateCcw, Users } from 'lucide-react';
import { StableMap, type StableZone, type StableMapLayer } from './StableMap';
import { StableCharts, StableSummary } from './StableSummary';

const zones: StableZone[] = [
  { id: 'north', name: 'North Paddock', kind: 'PADDOCK', x: 7.8, y: 9.3, width: 38.4, height: 37.1, marker: { x: 27, y: 29 }, notes: 'Fenced grass turnout beside the main lane.' },
  { id: 'south', name: 'South Pasture', kind: 'PASTURE', x: 8, y: 53.4, width: 37.3, height: 34, marker: { x: 27, y: 62.8 }, notes: 'Fenced pasture south of the turnout.' },
  { id: 'arena', name: 'Outdoor Arena', kind: 'ARENA', x: 59.8, y: 9.5, width: 29.7, height: 34.7, marker: { x: 60.9, y: 22.5 }, status: 'MAINTENANCE', notes: 'Sand arena across the lane from the paddock.' },
  { id: 'barn', name: 'Main Barn', kind: 'BARN', x: 58.3, y: 51.1, width: 30.3, height: 33.9, marker: { x: 61.8, y: 59.6 }, notes: 'Main stable building beside the courtyard.' },
];
const tasks = [
  { id: 'fence', zoneId: 'south', title: 'Walk the fence line', action: 'Complete fence check' },
  { id: 'footing', zoneId: 'arena', title: 'Inspect the footing', action: 'Complete footing check' },
  { id: 'grooming', zoneId: 'barn', title: 'Groom Clover', action: 'Log grooming' },
];
const horseNames: Record<string, string[]> = {
  north: ['Juniper', 'Ash'], south: ['Ollie', 'Fern', 'Maple'], arena: [], barn: ['Clover', 'Scout', 'Biscuit'],
};
const upcoming = [5, 7, 4, 2, 1, 0, 1, 0, 0, 1, 2].map((count, day) => ({ count, label: String(day + 2) }));
const navigation = [
  { label: 'Overview', icon: Grid2X2, layer: 'locations' },
  { label: 'Locations', icon: MapPin, layer: 'locations' },
  { label: 'Care schedule', icon: CalendarDays, layer: 'work' },
  { label: 'Horses', icon: Fence, layer: 'horses' },
] as const;

export function StableDemo() {
  const [completed, setCompleted] = useState<string[]>([]);
  const [reset, setReset] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [navItem, setNavItem] = useState('Overview');
  const [layer, setLayer] = useState<StableMapLayer>('locations');
  const open = tasks.length - completed.length;
  const forecast = [{ label: 'Today', count: open }, ...upcoming];
  const zoneInfo = Object.fromEntries(zones.map(zone => {
    const names = horseNames[zone.id];
    const care = tasks.filter(task => task.zoneId === zone.id);
    const pending = care.filter(task => !completed.includes(task.id)).length;
    return [zone.id, { horses: names.length, work: pending, complete: pending === 0 && care.length !== 0, search: [...names, ...care.map(task => task.title)].join(' ') }];
  }));

  function resetDemo() {
    setCompleted([]);
    setReset(value => value + 1);
    setLayer('locations');
    setNavItem('Overview');
  }

  return <section className="stable-experience stable-demo reference-canvas" id="demo" aria-label="Try the sample stable">
    <header className="reference-toolbar">
      <h1 className="reference-wordmark"><span className="stable-brand-mark" aria-hidden="true">R</span> Reinwell</h1>
      <div className="reference-account">
        <button type="button" className="reference-icon" aria-label="Reset demo" title="Reset demo" onClick={resetDemo}><RotateCcw size={16} /></button>
        <Link href="/login" className="reference-profile" aria-label="Sign in"><span className="reference-avatar" aria-hidden="true">WC</span><span><b>Willow Creek</b><small>Sample stable</small></span></Link>
      </div>
    </header>
    <nav className="reference-demo-rail" aria-label="Sample navigation" data-expanded={expanded} onKeyDown={event => {
      if (event.key === 'Escape') setExpanded(false);
    }}>
      <button type="button" className="reference-rail-toggle" aria-label={expanded ? 'Collapse navigation' : 'Expand navigation'} aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
        <PanelLeft size={17} /><span className="reference-rail-label">{expanded ? 'Collapse menu' : 'Expand menu'}</span>
      </button>
      {navigation.map(({ icon: Icon, label, layer: next }) => <button key={label} type="button" data-active={label === navItem} data-overview={label === 'Overview'} title={label}
        onClick={() => { setLayer(next); setNavItem(label); }}><Icon size={17} /><span className="reference-rail-label">{label}</span></button>)}
      <a href="#stable-activity" title="Recent activity"><Activity size={17} /><span className="reference-rail-label">Recent activity</span></a>
      <Link href="/signup" title="Create an account"><Users size={17} /><span className="reference-rail-label">Create an account</span></Link>
    </nav>
    <div className="stable-experience-grid">
      <div className="stable-map-column">
        <StableMap key={reset} zones={zones} info={zoneInfo} imageUrl="/media/stable-aerial.webp"
          imageSrcSet="/media/stable-aerial-small.webp 768w, /media/stable-aerial.webp 1200w" sample
          activeLayer={layer} onLayerChange={next => { setLayer(next); setNavItem(navigation.slice(1).find(item => item.layer === next)?.label ?? 'Overview'); }}>
          {zone => {
            const names = horseNames[zone.id];
            const care = tasks.filter(task => task.zoneId === zone.id);
            return <div className="stable-zone-content">
              {names.length > 0 && <p className="stable-zone-notes">Sample horses: {names.join(', ')}</p>}
              {layer === 'work' && (care.length ? care.map(task => {
                const done = completed.includes(task.id);
                return <div key={task.id} className="reference-sample-action">
                  {done ? <p role="status" className="stable-completion"><Check size={15} aria-hidden="true" /> Completed</p> : <button
                    type="button" className="button-primary" aria-label={`Complete sample task: ${task.title}`}
                    onClick={() => setCompleted(current => current.includes(task.id) ? current : [task.id, ...current])}>
                    <ClipboardCheck size={15} aria-hidden="true" />{task.action}
                  </button>}
                </div>;
              }) : <p className="stable-zone-notes">No sample care tasks here.</p>)}
            </div>;
          }}
        </StableMap>
        <StableCharts work={{ open, complete: completed.length }} week={forecast} />
      </div>
      <StableSummary title="Stable overview" work={{ open, complete: completed.length }} week={forecast} latestTask={tasks.find(task => !completed.includes(task.id))?.title} metrics={[
        { label: 'Horses', value: 8, kind: 'horse', note: 'In stable' },
        { label: 'Care to do', value: open, kind: 'due', note: 'Open' },
        { label: 'Completed', value: completed.length, kind: 'done', note: 'Today' },
        { label: 'Stable progress', value: Math.round(completed.length / tasks.length * 100), kind: 'attention' },
      ]} activity={[...completed.flatMap(id => {
        const task = tasks.find(item => item.id === id);
        return task ? [{ id, title: task.title, detail: `${zones.find(zone => zone.id === task.zoneId)?.name} · Completed` }] : [];
      }),
        { id: 'turnout', title: 'Morning turnout', detail: 'South Pasture' },
        { id: 'barn-check', title: 'Barn aisle checked', detail: 'Main Barn' },
        { id: 'arena', title: 'Footing inspection', detail: 'Outdoor Arena' },
      ]} />
    </div>
    <footer className="reference-footer"><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link></footer>
  </section>;
}
