'use client';

import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp, ImagePlus, MapPin, Plus, X } from 'lucide-react';
import {
  FARM_MAP_IMAGE_INPUT_LIMIT, FARM_MAP_IMAGE_TYPES, FARM_MAP_ZONE_LIMIT, FARM_ZONE_KINDS, FARM_ZONE_STATUSES,
  type FarmMap, type FarmMapZone,
} from '@/lib/farm-map-types';

type Option = { id: string; name: string };
type Props = { farmId: string; map: FarmMap | null; horses: Option[]; tasks: Option[] };

const numberFields = [
  { key: 'x', name: 'Left (%)', min: 0, max: 97 },
  { key: 'y', name: 'Top (%)', min: 0, max: 97 },
  { key: 'width', name: 'Width (%)', min: 3, max: 100 },
  { key: 'height', name: 'Height (%)', min: 3, max: 100 },
] as const;

function label(value: string) {
  return value.toLowerCase().replace(/_/g, ' ').replace(/^./, char => char.toUpperCase());
}

function ZoneLinks({ noun, options, selectedIds, onSelect, onRemove }: {
  noun: string; options: Option[]; selectedIds: string[]; onSelect: (id: string) => void; onRemove: (id: string) => void;
}) {
  const selected = options.filter(option => selectedIds.includes(option.id));
  const choices = options.filter(option => !selectedIds.includes(option.id));
  const inputId = `farm-map-link-${noun}`;

  return <fieldset className="min-w-0 rounded-xl border border-line p-3">
    <legend className="px-1 text-sm font-semibold text-ink">Linked {noun}s</legend>
    {selected.length > 0 && <ul className="mb-3 flex flex-wrap gap-2">
      {selected.map(option => <li key={option.id} className="flex items-center gap-1 rounded-lg bg-control pl-2 text-xs text-ink">
        {option.name}
        <button type="button" aria-label={`Unlink ${option.name}`} onClick={() => onRemove(option.id)} className="p-2">
          <X aria-hidden="true" size={14} />
        </button>
      </li>)}
    </ul>}
    <label htmlFor={inputId}>Assign {noun} to this zone</label>
    <select id={inputId} value="" disabled={!choices.length} onChange={event => onSelect(event.target.value)}>
      <option value="" disabled>{choices.length ? `Select a ${noun}` : `No other ${noun}s available`}</option>
      {choices.map(option => <option value={option.id} key={option.id}>{option.name}</option>)}
    </select>
  </fieldset>;
}

export function FarmMapEditor({ farmId, map, horses, tasks }: Props) {
  const router = useRouter();
  const [zones, setZones] = useState(map?.zones ?? []);
  const [selectedId, setSelectedId] = useState(map?.zones[0]?.id ?? '');
  const [version, setVersion] = useState(map?.version ?? 0);
  const [imageUrl, setImageUrl] = useState(map?.imageUrl ?? null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const selected = zones.find(zone => zone.id === selectedId);
  const selectedIndex = zones.findIndex(zone => zone.id === selectedId);

  function edit(update: Partial<FarmMapZone>) {
    setZones(items => items.map(zone => zone.id === selectedId ? { ...zone, ...update } : zone));
    setDirty(true);
    setMessage('');
  }

  function addZone() {
    if (zones.length >= FARM_MAP_ZONE_LIMIT) return;
    const id = crypto.randomUUID();
    const offset = (zones.length % 7) * 7;
    setZones([...zones, {
      id, name: `Zone ${zones.length + 1}`, kind: 'PADDOCK', status: 'OPEN', x: 10 + offset, y: 12 + offset,
      width: 25, height: 22, capacity: null, notes: null, horseIds: [], taskIds: [],
    }]);
    setSelectedId(id);
    setDirty(true);
    setMessage('');
  }

  function removeZone() {
    const rest = zones.filter(zone => zone.id !== selectedId);
    setZones(rest);
    setSelectedId(rest[Math.min(selectedIndex, rest.length - 1)]?.id ?? '');
    setDirty(true);
    setMessage('');
  }

  function shiftZone(offset: number) {
    const nextIndex = selectedIndex + offset;
    if (selectedIndex < 0 || nextIndex < 0 || nextIndex >= zones.length) return;
    const reordered = [...zones];
    [reordered[selectedIndex], reordered[nextIndex]] = [reordered[nextIndex], reordered[selectedIndex]];
    setZones(reordered);
    setDirty(true);
    setMessage('');
  }

  function assign(key: 'horseIds' | 'taskIds', id: string) {
    if (!id) return;
    setZones(items => items.map(zone => ({
      ...zone, [key]: zone.id === selectedId ? [...zone[key], id] : zone[key].filter(value => value !== id),
    })));
    setDirty(true);
    setMessage('');
  }

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyRef.current || !dirty) return;
    const invalid = zones.find(zone => !zone.name.trim() || zone.x < 0 || zone.y < 0 || zone.width < 3
      || zone.height < 3 || zone.x + zone.width > 100 || zone.y + zone.height > 100
      || (zone.capacity !== null && (!Number.isInteger(zone.capacity) || zone.capacity < 0 || zone.capacity > 1000)));
    if (invalid) {
      setSelectedId(invalid.id);
      setError('Give every zone a name, enter a valid capacity, and keep each rectangle inside the preview.');
      return;
    }
    await save('/api/farm-map', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ farmId, expectedVersion: version, zones }),
    }, 'Farm map published.', false);
  }

  async function setImage(event?: ChangeEvent<HTMLInputElement>) {
    const file = event?.target.files?.[0];
    if (event) event.target.value = '';
    if (event && !file) return;
    if (file && (!FARM_MAP_IMAGE_TYPES.includes(file.type) || file.size > FARM_MAP_IMAGE_INPUT_LIMIT)) {
      setError('Choose a JPEG, PNG, or WebP under 2 MiB.');
      return;
    }
    const query = new URLSearchParams({ farmId, expectedVersion: String(version) });
    await save(`/api/farm-map/image?${query}`, file ? {
      method: 'PUT', headers: { 'Content-Type': file.type }, body: file,
    } : { method: 'DELETE' }, file ? 'Aerial image saved.' : 'Aerial image removed.', true);
  }

  async function save(url: string, options: RequestInit, success: string, imageChange: boolean) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 20_000);
    try {
      const response = await fetch(url, { ...options, signal: controller.signal });
      const result = await response.json() as { version?: number; imageUrl?: string | null; error?: string };
      if (!response.ok || typeof result.version !== 'number') {
        setError(result.error || 'Could not confirm this change. Check the published map before retrying.');
        return;
      }
      setVersion(result.version);
      if (imageChange) setImageUrl(result.imageUrl ?? null);
      else setDirty(false);
      setMessage(success);
      router.refresh();
    } catch {
      setError('The connection dropped before confirmation. Check the published map before retrying.');
    } finally {
      window.clearTimeout(timer);
      setBusy(false);
      busyRef.current = false;
    }
  }

  return <form onSubmit={publish}>
    <fieldset disabled={busy} className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(20rem,0.75fr)]">
      <section className="premium-card min-w-0 rounded-2xl p-4 sm:p-5" aria-labelledby="farm-map-preview">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 id="farm-map-preview" className="text-lg font-semibold text-ink">Map preview</h2>
          <button className="button-secondary" type="button" onClick={addZone} disabled={zones.length >= FARM_MAP_ZONE_LIMIT}>
            <Plus aria-hidden="true" size={16} /> Add zone
          </button>
        </div>
        <div className="relative isolate aspect-[16/10] overflow-hidden rounded-xl border border-line bg-[#182519]"
          style={{ backgroundImage: 'linear-gradient(#b7be9830 1px, transparent 1px), linear-gradient(90deg, #b7be9830 1px, transparent 1px)', backgroundSize: '10% 10%' }}>
          {imageUrl && <img alt="" src={imageUrl} className="absolute inset-0 h-full w-full object-cover opacity-80" onError={event => { event.currentTarget.style.display = 'none'; }} key={imageUrl} />}
          {zones.length === 0 && <div className="absolute inset-0 grid place-content-center text-center text-sm text-ink">
            <MapPin aria-hidden="true" size={22} className="mx-auto mb-2 text-gold" />
            Add a zone to start the layout.
          </div>}
          {zones.map(zone => <button key={zone.id} type="button" onClick={() => setSelectedId(zone.id)} aria-label={`Edit ${zone.name || 'unnamed zone'} on map`} aria-pressed={zone.id === selectedId}
            className={`absolute overflow-hidden rounded border p-1 text-xs font-semibold ${zone.id === selectedId ? 'z-10 border-gold bg-[#a77c2f99] text-white' : 'border-[#abbb98] bg-[#243724af] text-white hover:border-gold'}`}
            style={{ left: `${zone.x}%`, top: `${zone.y}%`, width: `${zone.width}%`, height: `${zone.height}%` }}>
            <span className="block truncate">{zone.name}</span>
          </button>)}
        </div>
        {zones.length > 0 && <ul className="mt-4 flex flex-wrap gap-2" aria-label="Zones in map order">
          {zones.map(zone => <li key={zone.id}><button type="button" aria-pressed={zone.id === selectedId} onClick={() => setSelectedId(zone.id)}
            className={`rounded-lg border px-3 py-2 text-sm ${zone.id === selectedId ? 'border-gold text-gold' : 'border-line text-ink'}`}>
            {zone.name || 'Unnamed zone'}
          </button></li>)}
        </ul>}
        <div className="mt-5 border-t border-line pt-4">
          <h3 className="text-sm font-semibold text-ink">Aerial image</h3>
          <p className="mt-2 text-sm text-muted">Farm members can view this image. It is cropped to the preview rectangle.</p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <label className="button-secondary cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-gold">
              <ImagePlus aria-hidden="true" size={16} /> {imageUrl ? 'Replace aerial image' : 'Upload aerial image'}
              <input type="file" className="sr-only" accept={FARM_MAP_IMAGE_TYPES.join(',')} onChange={setImage} />
            </label>
            {imageUrl && <button type="button" className="button-secondary" onClick={() => void setImage()}>Remove image</button>}
          </div>
        </div>
      </section>

      <section className="premium-card min-w-0 rounded-2xl p-4 sm:p-5" aria-labelledby="farm-map-details">
        <h2 id="farm-map-details" className="text-lg font-semibold text-ink">Zone details</h2>
        {selected ? <div className="reinwell-form mt-4 grid gap-4">
          <label>Zone name<input required maxLength={80} value={selected.name} onChange={event => edit({ name: event.target.value })} /></label>
          <div className="grid grid-cols-2 gap-3">
            <div><label htmlFor="farm-map-zone-kind">Type</label><select id="farm-map-zone-kind" value={selected.kind} onChange={event => edit({ kind: event.target.value })}>{FARM_ZONE_KINDS.map(kind => <option key={kind} value={kind}>{label(kind)}</option>)}</select></div>
            <div><label htmlFor="farm-map-zone-status">Status</label><select id="farm-map-zone-status" value={selected.status} onChange={event => edit({ status: event.target.value })}>{FARM_ZONE_STATUSES.map(status => <option key={status} value={status}>{label(status)}</option>)}</select></div>
          </div>
          <fieldset className="min-w-0 rounded-xl border border-line p-3">
            <legend className="px-1 text-sm font-semibold text-ink">Position and size</legend>
            <div className="grid grid-cols-2 gap-3">
              {numberFields.map(field => <label key={field.key}>{field.name}<input type="number" min={field.min} max={field.max} step="0.1" required value={selected[field.key]}
                onChange={event => edit({ [field.key]: Number(event.target.value) })} /></label>)}
            </div>
          </fieldset>
          <label>Capacity<input type="number" min={0} max={1000} step={1} value={selected.capacity ?? ''} onChange={event => edit({ capacity: event.target.value === '' ? null : Number(event.target.value) })} /></label>
          <label>Notes<textarea rows={2} maxLength={500} value={selected.notes ?? ''} onChange={event => edit({ notes: event.target.value })} /></label>
          <ZoneLinks noun="horse" options={horses} selectedIds={selected.horseIds} onSelect={id => assign('horseIds', id)}
            onRemove={id => edit({ horseIds: selected.horseIds.filter(value => value !== id) })} />
          <ZoneLinks noun="task" options={tasks} selectedIds={selected.taskIds} onSelect={id => assign('taskIds', id)}
            onRemove={id => edit({ taskIds: selected.taskIds.filter(value => value !== id) })} />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="button-secondary" disabled={selectedIndex <= 0} onClick={() => shiftZone(-1)}><ArrowUp aria-hidden="true" size={16} /> Move earlier</button>
            <button type="button" className="button-secondary" disabled={selectedIndex >= zones.length - 1} onClick={() => shiftZone(1)}><ArrowDown aria-hidden="true" size={16} /> Move later</button>
            <button type="button" className="button-secondary text-danger" onClick={removeZone}>Remove zone</button>
          </div>
        </div> : <p className="mt-3 text-sm text-muted">Choose a zone to change its position or link horses and work.</p>}
      </section>
    </fieldset>

    <div className="mt-5 flex flex-wrap items-center gap-3">
      <button className="button-primary" type="submit" disabled={busy || !dirty}>Publish farm map</button>
      {busy ? <p role="status" className="text-sm text-muted">Saving farm map…</p>
        : message ? <p role="status" className="text-sm text-gold">{message}</p>
          : dirty ? <p className="text-sm text-muted">Unpublished changes</p> : null}
    </div>
    {error && <div className="mt-3 flex flex-wrap items-center gap-3"><p className="form-error" role="alert">{error}</p>
      <button type="button" className="button-secondary" onClick={() => window.location.reload()}>{dirty ? 'Discard draft and reload' : 'Reload published map'}</button>
    </div>}
  </form>;
}
