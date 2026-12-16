'use client';

import { useState } from 'react';
import { FARM_MAP_IMAGE_BACKGROUND, type FarmMapImageFit, type FarmMapZone } from '@/lib/farm-map-types';

export function FarmMapImageReview({ source, zones, busy, onSave, onCancel }: {
  source: string;
  zones: FarmMapZone[];
  busy: boolean;
  onSave: (fit: FarmMapImageFit) => void;
  onCancel: () => void;
}) {
  const [fit, setFit] = useState<FarmMapImageFit>('contain');
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  return <section className="mt-4 rounded-xl border border-line p-3 sm:p-4" aria-labelledby="farm-map-image-review">
    <h4 id="farm-map-image-review" className="text-sm font-semibold text-ink">Preview your aerial image</h4>
    {zones.length > 0 && <p className="mt-1 text-xs text-muted">Zone locations stay fixed. Check that the outlines still line up with this image.</p>}
    <div className="relative mt-3 aspect-[16/10] overflow-hidden rounded-lg border border-line" style={{ backgroundColor: FARM_MAP_IMAGE_BACKGROUND }}>
      <img src={source} alt="Aerial image preview" onLoad={() => setStatus('ready')} onError={() => setStatus('error')}
        className="absolute inset-0 h-full w-full" style={{ objectFit: fit }} />
      {status === 'ready' && zones.map(zone => <div key={zone.id} aria-hidden="true" className="pointer-events-none absolute border border-dashed border-yellow-200 bg-black/10"
        style={{ left: `${zone.x}%`, top: `${zone.y}%`, width: `${zone.width}%`, height: `${zone.height}%` }} />)}
    </div>
    {status === 'error' ? <p role="alert" className="mt-3 text-sm text-muted">This file could not be opened. Choose another JPEG, PNG, or WebP.</p> :
      <fieldset className="mt-3 flex flex-wrap gap-2" disabled={busy}>
        <legend className="mb-2 text-xs font-semibold text-ink">Image framing</legend>
        <label className="button-secondary cursor-pointer has-[:checked]:border-gold">
          <input type="radio" name="farm-map-image-fit" checked={fit === 'contain'} onChange={() => setFit('contain')} className="accent-gold" /> Fit whole photo
        </label>
        <label className="button-secondary cursor-pointer has-[:checked]:border-gold">
          <input type="radio" name="farm-map-image-fit" checked={fit === 'cover'} onChange={() => setFit('cover')} className="accent-gold" /> Fill map and crop edges
        </label>
      </fieldset>}
    <div className="mt-3 flex flex-wrap gap-2">
      <button type="button" className="button-primary" disabled={busy || status !== 'ready'} onClick={() => onSave(fit)}>Save aerial image</button>
      <button type="button" className="button-secondary" disabled={busy} onClick={onCancel}>Cancel image upload</button>
    </div>
  </section>;
}
