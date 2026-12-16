'use client';

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp, ImagePlus, Plus, Scan, ScanLine, X } from 'lucide-react';
import { mapRectanglesOverlap, moveMapRectangle, resizeMapRectangle, sameMapRectangle, type MapRectangle } from '@/lib/farm-map-geometry';
import type { FarmMapSuggestion } from '@/lib/farm-map-suggestions';
import {
  FARM_MAP_IMAGE_INPUT_LIMIT, FARM_MAP_IMAGE_TYPES, FARM_MAP_ZONE_LIMIT, FARM_ZONE_KINDS, FARM_ZONE_STATUSES,
  type FarmMap, type FarmMapImageFit, type FarmMapZone,
} from '@/lib/farm-map-types';
import { FarmMapCanvas } from './FarmMapCanvas';
import { FarmMapImageReview } from './FarmMapImageReview';

type Option = { id: string; name: string };
type Props = { farmId: string; map: FarmMap | null; horses: Option[]; tasks: Option[] };

const positionButtons = [
  { label: 'Left', x: -2, y: 0 }, { label: 'Right', x: 2, y: 0 },
  { label: 'Up', x: 0, y: -2 }, { label: 'Down', x: 0, y: 2 },
];

const sizeButtons = [
  { label: 'Narrower', x: -2, y: 0 }, { label: 'Wider', x: 2, y: 0 },
  { label: 'Shorter', x: 0, y: -2 }, { label: 'Taller', x: 0, y: 2 },
];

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
  const [imageDraft, setImageDraft] = useState<{ file: File; source: string } | null>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const [drawing, setDrawing] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [suggestionRun, setSuggestionRun] = useState<{ imageUrl: string; items: FarmMapSuggestion[] } | null>(null);
  const [suggestionError, setSuggestionError] = useState('');
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const selected = zones.find(zone => zone.id === selectedId);
  const selectedIndex = zones.findIndex(zone => zone.id === selectedId);
  const suggestions = suggestionRun?.imageUrl === imageUrl ? suggestionRun.items.filter(suggestion =>
    !zones.some(zone => mapRectanglesOverlap(zone, suggestion))) : [];
  const atZoneLimit = zones.length >= FARM_MAP_ZONE_LIMIT;

  useEffect(() => {
    if (imageDraft) return () => URL.revokeObjectURL(imageDraft.source);
  }, [imageDraft]);

  function edit(update: Partial<FarmMapZone>) {
    setZones(items => items.map(zone => zone.id === selectedId ? { ...zone, ...update } : zone));
    setDirty(true);
    setMessage('');
  }

  function changeGeometry(id: string, rectangle: MapRectangle) {
    const zone = zones.find(item => item.id === id);
    if (!zone || sameMapRectangle(zone, rectangle)) return;
    setZones(items => items.map(item => item.id === id ? { ...item, ...rectangle } : item));
    setDirty(true);
    setMessage('');
  }

  function addZone(rectangle?: MapRectangle, name = `Zone ${zones.length + 1}`, kind = 'PADDOCK') {
    if (atZoneLimit) return;
    const id = crypto.randomUUID();
    const offset = (zones.length % 5) * 3;
    setZones([...zones, {
      ...(rectangle ?? { x: 37.5 + offset, y: 39 + offset, width: 25, height: 22 }),
      id, name, kind, status: 'OPEN', capacity: null, notes: null, horseIds: [], taskIds: [],
    }]);
    setSelectedId(id);
    setDrawing(false);
    setDirty(true);
    setMessage('');
  }

  function dismissSuggestion(id: string) {
    setSuggestionRun(run => run && { ...run, items: run.items.filter(item => item.id !== id) });
  }

  async function suggestZones() {
    if (!imageUrl || analyzing) return;
    const image = imageRef.current;
    setSuggestionError('');
    if (!image) {
      setSuggestionError('The aerial image could not be loaded. Reload it or choose another image.');
      return;
    }
    setAnalyzing(true);
    try {
      const { analyzeFarmMapImage } = await import('@/lib/farm-map-suggestions');
      setSuggestionRun({ imageUrl, items: await analyzeFarmMapImage(image) });
    } catch {
      setSuggestionError('The aerial image could not be analyzed. You can still draw zones on the map.');
    } finally {
      setAnalyzing(false);
    }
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

  function previewImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!FARM_MAP_IMAGE_TYPES.includes(file.type) || file.size > FARM_MAP_IMAGE_INPUT_LIMIT) {
      setError('Choose a JPEG, PNG, or WebP under 2 MiB.');
      return;
    }
    setError('');
    setImageDraft({ file, source: URL.createObjectURL(file) });
  }

  async function setImage(fit?: FarmMapImageFit) {
    const file = fit && imageDraft?.file;
    if (fit && !file) return;
    const query = new URLSearchParams({ farmId, expectedVersion: String(version) });
    if (fit) query.set('fit', fit);
    const saved = await save(`/api/farm-map/image?${query}`, file ? {
      method: 'PUT', headers: { 'Content-Type': file.type }, body: file,
    } : { method: 'DELETE' }, file ? 'Aerial image saved.' : 'Aerial image removed.', true);
    if (saved) setImageDraft(null);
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
      if (imageChange) {
        setImageUrl(result.imageUrl ?? null);
        setSuggestionRun(null);
        setSuggestionError('');
      } else setDirty(false);
      setMessage(success);
      router.refresh();
      return true;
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
          <div className="flex flex-wrap gap-2">
            <button className={drawing ? 'button-primary' : 'button-secondary'} type="button" aria-pressed={drawing}
              onClick={() => setDrawing(value => !value)} disabled={atZoneLimit}>
              <Scan aria-hidden="true" size={16} /> {drawing ? 'Cancel drawing' : 'Draw zone'}
            </button>
            <button className="button-secondary" type="button" onClick={() => addZone()} disabled={atZoneLimit}>
              <Plus aria-hidden="true" size={16} /> Add zone
            </button>
          </div>
        </div>
        <p id="farm-map-controls" className="mb-3 text-sm text-muted" aria-live="polite">
          {drawing ? 'Drag across the map to draw a zone.' : 'Drag a zone to move it. Drag its corner handle to resize it.'}
        </p>
        <FarmMapCanvas zones={zones} selectedId={selectedId} drawing={drawing} disabled={busy} imageUrl={imageUrl}
          imageRef={imageRef} suggestions={suggestions} onSelect={setSelectedId} onChange={changeGeometry}
          onDraw={addZone} onCancelDraw={() => setDrawing(false)} />
        {zones.length > 0 && <ul className="mt-4 flex flex-wrap gap-2" aria-label="Zones in map order">
          {zones.map(zone => <li key={zone.id}><button type="button" aria-pressed={zone.id === selectedId} onClick={() => setSelectedId(zone.id)}
            className={`rounded-lg border px-3 py-2 text-sm ${zone.id === selectedId ? 'border-gold text-gold' : 'border-line text-ink'}`}>
            {zone.name || 'Unnamed zone'}
          </button></li>)}
        </ul>}
        <div className="mt-5 border-t border-line pt-4">
          <h3 className="text-sm font-semibold text-ink">Aerial image</h3>
          <p className="mt-2 text-sm text-muted">Use a sharp, straight-down photo with map labels turned off. You can preview the framing before sharing the image with farm members.</p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <label className="button-secondary cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-gold">
              <ImagePlus aria-hidden="true" size={16} /> {imageUrl ? 'Replace aerial image' : 'Upload aerial image'}
              <input type="file" className="sr-only" accept={FARM_MAP_IMAGE_TYPES.join(',')} onChange={previewImage} disabled={analyzing} />
            </label>
            {imageUrl && !imageDraft && <>
              <button type="button" className="button-secondary" onClick={() => void suggestZones()} disabled={analyzing || atZoneLimit}>
                <ScanLine aria-hidden="true" size={16} /> {analyzing ? 'Analyzing image…' : 'Suggest zones'}
              </button>
              <button type="button" className="button-secondary" onClick={() => void setImage()} disabled={analyzing}>Remove image</button>
            </>}
          </div>
          {imageDraft && <FarmMapImageReview key={imageDraft.source} source={imageDraft.source} zones={zones} busy={busy}
            onSave={fit => void setImage(fit)} onCancel={() => setImageDraft(null)} />}
          {suggestionError && <p role="status" className="mt-3 text-sm text-muted">{suggestionError}</p>}
          {suggestions.length > 0 && <div className="mt-4 rounded-xl border border-line p-3">
            <h4 className="text-sm font-semibold text-ink">Suggested zones</h4>
            <p className="mt-1 text-xs text-muted">Use the numbered outlines as starting points. Check fences, boundaries, and how each area is used before publishing.</p>
            <ol className="mt-2 divide-y divide-line">
              {suggestions.map((suggestion, index) => <li key={suggestion.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
                <span className="text-sm text-ink">{index + 1}. {suggestion.label}</span>
                <div className="flex flex-wrap gap-1">
                  <button type="button" className="button-secondary" aria-label={`Add suggestion ${index + 1}: ${suggestion.label}`} disabled={atZoneLimit}
                    onClick={() => {
                      const { x, y, width, height, kind, label } = suggestion;
                      addZone({ x, y, width, height }, label, kind);
                      dismissSuggestion(suggestion.id);
                    }}>Add draft</button>
                  <button type="button" className="px-3 py-2 text-sm text-muted" aria-label={`Dismiss suggestion ${index + 1}: ${suggestion.label}`} onClick={() => dismissSuggestion(suggestion.id)}>Dismiss</button>
                </div>
              </li>)}
            </ol>
          </div>}
          {suggestionRun && suggestionRun.imageUrl === imageUrl && suggestions.length === 0 && !analyzing &&
            <p role="status" className="mt-3 text-sm text-muted">{suggestionRun.items.length ? 'All matching areas already overlap zones.' : 'No more clear zone suggestions. You can draw zones directly on the map.'}</p>}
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
          <details className="min-w-0 rounded-xl border border-line p-3">
            <summary className="cursor-pointer text-sm font-semibold text-ink">Adjust without dragging</summary>
            <div role="group" aria-label="Move zone" className="mt-3 flex flex-wrap gap-2">
              {positionButtons.map(delta => <button type="button" key={delta.label} className="button-secondary" aria-label={`Move zone ${delta.label.toLowerCase()}`}
                onClick={() => changeGeometry(selected.id, moveMapRectangle(selected, delta))}>{delta.label}</button>)}
            </div>
            <div role="group" aria-label="Resize zone" className="mt-2 flex flex-wrap gap-2">
              {sizeButtons.map(delta => <button type="button" key={delta.label} className="button-secondary" aria-label={`Make zone ${delta.label.toLowerCase()}`}
                onClick={() => changeGeometry(selected.id, resizeMapRectangle(selected, delta))}>{delta.label}</button>)}
            </div>
          </details>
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
