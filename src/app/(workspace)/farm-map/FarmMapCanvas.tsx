'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import { MapPin } from 'lucide-react';
import { drawMapRectangle, mapPoint, moveMapRectangle, resizeMapRectangle, sameMapRectangle, type MapPoint, type MapRectangle } from '@/lib/farm-map-geometry';
import type { FarmMapSuggestion } from '@/lib/farm-map-suggestions';
import type { FarmMapZone } from '@/lib/farm-map-types';

type Props = {
  zones: FarmMapZone[];
  selectedId: string;
  drawing: boolean;
  disabled: boolean;
  imageUrl: string | null;
  imageRef: RefObject<HTMLImageElement>;
  suggestions: FarmMapSuggestion[];
  onSelect: (id: string) => void;
  onChange: (id: string, rectangle: MapRectangle) => void;
  onDraw: (rectangle: MapRectangle) => void;
  onCancelDraw: () => void;
};

type Gesture = { pointerId: number; start: MapPoint; clientX: number; clientY: number } & (
  { mode: 'draw' } | { mode: 'move' | 'resize'; zone: FarmMapZone }
);

type Preview = { id?: string; rectangle: MapRectangle };

const arrows: Record<string, MapPoint> = {
  ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 },
};

function rectangleStyle({ x, y, width, height }: MapRectangle) {
  return { left: `${x}%`, top: `${y}%`, width: `${width}%`, height: `${height}%` };
}

export function FarmMapCanvas({ zones, selectedId, drawing, disabled, imageUrl, imageRef, suggestions, onSelect, onChange, onDraw, onCancelDraw }: Props) {
  const canvas = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [failedImage, setFailedImage] = useState<string | null>(null);
  const selected = zones.find(zone => zone.id === selectedId);
  const selectedRectangle = preview?.id === selected?.id ? preview?.rectangle : selected;
  const loadedImageUrl = failedImage === imageUrl ? null : imageUrl;

  // Zone buttons are disabled while drawing, so focus is usually outside the canvas.
  useEffect(() => {
    if (!drawing) return;
    function cancel(event: globalThis.KeyboardEvent) {
      if (event.key !== 'Escape') return;
      gesture.current = null;
      setPreview(null);
      onCancelDraw();
    }
    window.addEventListener('keydown', cancel);
    return () => window.removeEventListener('keydown', cancel);
  }, [drawing, onCancelDraw]);

  function start(event: PointerEvent<HTMLElement>, target: { mode: 'draw' } | { mode: 'move' | 'resize'; zone: FarmMapZone }) {
    if (disabled || !event.isPrimary || event.button !== 0 || gesture.current || !canvas.current) return;
    if (target.mode !== 'draw') onSelect(target.zone.id);
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const { pointerId, clientX, clientY } = event;
    gesture.current = { ...target, pointerId, clientX, clientY, start: mapPoint(clientX, clientY, canvas.current.getBoundingClientRect()) };
  }

  function update(event: PointerEvent<HTMLElement>): Preview | null {
    const active = gesture.current;
    if (!active || active.pointerId !== event.pointerId || !canvas.current || disabled) return null;
    if (Math.hypot(event.clientX - active.clientX, event.clientY - active.clientY) < 3) return null;
    const end = mapPoint(event.clientX, event.clientY, canvas.current.getBoundingClientRect());
    if (active.mode === 'draw') {
      const rectangle = drawMapRectangle(active.start, end);
      return rectangle ? { rectangle } : null;
    }
    const delta = { x: end.x - active.start.x, y: end.y - active.start.y };
    const rectangle = active.mode === 'move' ? moveMapRectangle(active.zone, delta) : resizeMapRectangle(active.zone, delta);
    return sameMapRectangle(rectangle, active.zone) ? null : { id: active.zone.id, rectangle };
  }

  function clear() {
    gesture.current = null;
    setPreview(null);
  }

  function finish(event: PointerEvent<HTMLElement>) {
    if (gesture.current?.pointerId !== event.pointerId) return;
    const result = update(event);
    clear();
    if (result?.id) onChange(result.id, result.rectangle);
    else if (result) onDraw(result.rectangle);
  }

  function keyboard(event: KeyboardEvent<HTMLButtonElement>, zone: FarmMapZone, resize = false) {
    const delta = arrows[event.key];
    if (!delta || disabled || drawing) return;
    event.preventDefault();
    onSelect(zone.id);
    const rectangle = resize || event.shiftKey ? resizeMapRectangle(zone, delta) : moveMapRectangle(zone, delta);
    if (!sameMapRectangle(rectangle, zone)) onChange(zone.id, rectangle);
  }

  return <div className="relative isolate aspect-[16/10] overflow-hidden rounded-xl border border-line bg-[#182519]">
    <div ref={canvas} role="group" aria-label="Zone placement" aria-describedby="farm-map-controls"
      className={`absolute inset-0 select-none ${drawing ? 'cursor-crosshair touch-none' : ''}`}
      style={!loadedImageUrl ? { backgroundImage: 'linear-gradient(#b7be9824 1px, transparent 1px), linear-gradient(90deg, #b7be9824 1px, transparent 1px)', backgroundSize: '10% 10%' } : undefined}
      onPointerDown={event => { if (drawing) start(event, { mode: 'draw' }); }}
      onPointerMove={event => { if (gesture.current?.pointerId === event.pointerId) setPreview(update(event)); }}
      onPointerUp={finish}
      onPointerCancel={event => { if (gesture.current?.pointerId === event.pointerId) clear(); }}
      onLostPointerCapture={event => { if (gesture.current?.pointerId === event.pointerId) clear(); }}
      onKeyDown={event => {
        if (event.key === 'Escape' && (drawing || gesture.current)) {
          clear();
          onCancelDraw();
        }
      }}>
      {loadedImageUrl && <img ref={imageRef} alt="" draggable={false} src={loadedImageUrl} className="pointer-events-none absolute inset-0 h-full w-full object-fill" onError={() => setFailedImage(loadedImageUrl)} key={loadedImageUrl} />}
      {zones.length === 0 && !drawing && !loadedImageUrl && <div className="pointer-events-none absolute inset-0 grid place-content-center px-4 text-center text-sm text-ink">
        <MapPin aria-hidden="true" size={22} className="mx-auto mb-2 text-gold" />
        Add a zone to start the layout.
      </div>}
      {suggestions.map((suggestion, index) => <div key={suggestion.id} aria-hidden="true" style={rectangleStyle(suggestion)}
        className="pointer-events-none absolute z-10 rounded border-2 border-dashed border-white bg-[#101e1255]">
        <span className="absolute left-0 top-0 grid h-5 w-5 place-items-center rounded-br bg-[#112412] text-[10px] font-bold text-white">{index + 1}</span>
      </div>)}
      {zones.map(zone => <button key={zone.id} type="button" onClick={() => onSelect(zone.id)} disabled={disabled || drawing}
        onPointerDown={event => start(event, { mode: 'move', zone })} onKeyDown={event => keyboard(event, zone)}
        aria-label={`Edit ${zone.name || 'unnamed zone'} on map`} aria-pressed={zone.id === selectedId}
        className={`absolute touch-none overflow-hidden rounded border p-1 text-xs font-semibold text-white active:cursor-grabbing ${drawing ? 'pointer-events-none' : 'cursor-grab'} ${zone.id === selectedId ? 'z-20 border-2 border-gold bg-[#80601d7a]' : 'border-[#d2e1c2] bg-[#203020a8] hover:border-gold'}`}
        style={rectangleStyle(preview?.id === zone.id ? preview.rectangle : zone)}>
        <span className="block truncate drop-shadow">{zone.name}</span>
      </button>)}
      {selected && selectedRectangle && !drawing && <button type="button" disabled={disabled}
        aria-label={`Resize ${selected.name || 'unnamed zone'}`} onPointerDown={event => start(event, { mode: 'resize', zone: selected })}
        onKeyDown={event => keyboard(event, selected, true)}
        className="absolute z-30 grid h-10 w-10 cursor-nwse-resize touch-none place-items-center"
        style={{ left: `clamp(0px, calc(${selectedRectangle.x + selectedRectangle.width}% - 20px), calc(100% - 40px))`, top: `clamp(0px, calc(${selectedRectangle.y + selectedRectangle.height}% - 20px), calc(100% - 40px))` }}>
        <span aria-hidden="true" className="h-3.5 w-3.5 rounded-sm border border-[#453415] bg-[#f3cc6e] shadow" />
      </button>}
      {preview && !preview.id && <div aria-hidden="true" className="pointer-events-none absolute z-30 rounded border-2 border-gold bg-[#80601d7a]" style={rectangleStyle(preview.rectangle)} />}
    </div>
  </div>;
}
