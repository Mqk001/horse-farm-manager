'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronRight, CircleDot, List, Map as MapIcon, Minus, Plus, RotateCcw, Search, X } from 'lucide-react';

export type StableZone = {
  id: string;
  name: string;
  kind: string;
  x: number;
  y: number;
  width: number;
  height: number;
  capacity?: number | null;
  status?: string;
  marker?: { x: number; y: number };
  notes?: string | null;
};

export type StableZoneInfo = { work: number; horses: number; complete?: boolean; search?: string };
export type StableMapLayer = 'locations' | 'work' | 'horses' | 'status';
type Layer = StableMapLayer;
const layers: { id: Layer; name: string }[] = [
  { id: 'work', name: 'Care' },
  { id: 'locations', name: 'Locations' },
  { id: 'horses', name: 'Horses' },
  { id: 'status', name: 'Status' },
];

const zoneLabels: Record<string, string> = {
  PADDOCK: 'Paddock', PASTURE: 'Pasture', STALL: 'Stall', BARN: 'Barn',
  ARENA: 'Arena', GATE: 'Gate', ROUTE: 'Route', WATER_POINT: 'Water point', SERVICE_AREA: 'Service area',
};

function zoneLabel(zone: StableZone) {
  return zoneLabels[zone.kind] ?? zone.kind;
}

function layerLabel(layer: Layer, info?: StableZoneInfo) {
  if (layer === 'work') return info?.work ? `${info.work} open` : 'Clear';
  if (layer === 'horses') return `${info?.horses ?? 0} assigned`;
}

function zoneStatus(status?: string) {
  if (status === 'CLOSED') return 'Closed';
  if (status === 'MAINTENANCE') return 'Maintenance';
  return 'Open';
}

export function StableMap<Zone extends StableZone>({ zones, info, imageUrl, imageSrcSet, sample = false, shareSelection = false, activeLayer, onLayerChange, className, children }: {
  zones: readonly Zone[];
  info: Record<string, StableZoneInfo>;
  imageUrl?: string | null;
  imageSrcSet?: string;
  sample?: boolean;
  shareSelection?: boolean;
  activeLayer?: StableMapLayer;
  onLayerChange?: (value: StableMapLayer) => void;
  className?: string;
  children: (zone: Zone) => ReactNode;
}) {
  const [selected, setSelected] = useState<string>();
  const [localLayer, setLocalLayer] = useState<Layer>('locations');
  const [detailOpen, setDetailOpen] = useState(false);
  const layer = activeLayer ?? localLayer;
  const [query, setQuery] = useState('');
  const [view, setView] = useState<'auto' | 'map' | 'list'>('auto');
  const [zoom, setZoom] = useState(1);
  const [failedImage, setFailedImage] = useState<string>();
  const searchId = useId();
  const detailId = useId();
  const viewport = useRef<HTMLDivElement>(null);
  const aerialImage = useRef<HTMLImageElement>(null);
  const lastTrigger = useRef<HTMLElement | null>(null);
  const urlKey = shareSelection ? 'zone' : null;

  useEffect(() => {
    if (!urlKey) return;
    const restore = () => {
      const id = new URL(window.location.href).searchParams.get(urlKey) ?? undefined;
      setSelected(id);
      setDetailOpen(Boolean(id));
    };
    restore();
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, [urlKey]);

  useEffect(() => {
    const image = aerialImage.current;
    if (imageUrl && image?.complete && image.naturalWidth === 0) setFailedImage(imageUrl);
  }, [imageUrl]);

  function choose(id: string | undefined, trigger?: HTMLElement) {
    if (trigger) lastTrigger.current = trigger;
    setSelected(id);
    setDetailOpen(Boolean(id));
    if (urlKey) {
      const url = new URL(window.location.href);
      if (id) url.searchParams.set(urlKey, id);
      else url.searchParams.delete(urlKey);
      if (url.href !== window.location.href) window.history.pushState(null, '', url);
    }
  }

  const active = zones.find(zone => zone.id === selected);
  const normalized = query.toLowerCase().trim();
  const matches = normalized
    ? zones.filter(zone => `${zone.name} ${zoneLabel(zone)} ${info[zone.id]?.search ?? ''}`.toLowerCase().includes(normalized))
    : zones;
  const showPhoto = imageUrl && failedImage !== imageUrl;
  const imageUnavailable = Boolean(imageUrl && !showPhoto);
  const showDetailPhoto = Boolean(showPhoto && !sample);

  return <section aria-label="Stable map" className={`stable-map ${className ?? ''}`} data-view={view} data-layer={layer} data-detail={Boolean(detailOpen && active)}
    onKeyDown={event => { if (event.key === 'Escape' && selected) { choose(undefined); lastTrigger.current?.focus(); } }}>
    <div className="stable-map-toolbar">
      <div className="stable-map-search">
        <label className="sr-only" htmlFor={searchId}>Find a location</label>
        <Search size={17} aria-hidden="true" />
        <input id={searchId} type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search locations, horses, care…" />
      </div>
      <div className="stable-view-toggle" aria-label="Location view">
        <button type="button" aria-label="Map view" title="Map view" aria-pressed={view === 'map'} onClick={() => setView('map')}><MapIcon size={17} /></button>
        <button type="button" aria-label="List view" title="List view" aria-pressed={view === 'list'} onClick={() => setView('list')}><List size={17} /></button>
      </div>
    </div>
    <div className="stable-map-body">
      <div className="stable-map-visual">
        <div className="stable-map-viewport" tabIndex={zoom > 1 ? 0 : undefined} ref={viewport} aria-label={zoom > 1 ? 'Scrollable stable map' : undefined}>
          <div className="stable-scene" style={{ width: `${zoom * 100}%` }}>
            {showPhoto && <img
              ref={aerialImage} className="stable-aerial" alt="" src={imageUrl}
              srcSet={imageSrcSet}
              sizes={imageSrcSet ? '100vw' : undefined}
              fetchPriority={sample ? 'high' : undefined} loading={sample ? 'eager' : 'lazy'} decoding="async" onError={() => setFailedImage(imageUrl)}
            />}
            <div className="stable-scene-shade" aria-hidden="true" />
            {matches.map(zone => <button
              key={zone.id} type="button" className="stable-zone" data-zone-status={zone.status} data-complete={info[zone.id]?.complete}
              aria-label={zone.name} aria-pressed={active?.id === zone.id} aria-controls={detailOpen && active?.id === zone.id ? detailId : undefined}
              onClick={event => choose(selected === zone.id && detailOpen ? undefined : zone.id, event.currentTarget)}
              style={{
                left: `${zone.x}%`, top: `${zone.y}%`, width: `${zone.width}%`, height: `${zone.height}%`,
                '--marker-x': zone.marker ? `${(zone.marker.x - zone.x) / zone.width * 100}%` : '50%',
                '--marker-y': zone.marker ? `${(zone.marker.y - zone.y) / zone.height * 100}%` : '50%',
              } as React.CSSProperties}
            >
              <span className="stable-zone-pin" aria-hidden="true"><CircleDot size={13} /> {zone.name}
                {active?.id === zone.id && !sample
                  ? <span>· {info[zone.id]?.complete ? 'Complete' : info[zone.id]?.work ? 'Ready' : zoneStatus(zone.status)}</span>
                  : layer !== 'locations' && <span>· {layerLabel(layer, info[zone.id]) ?? zoneStatus(zone.status)}</span>}
              </span><span className="stable-zone-dot" aria-hidden="true" />
            </button>)}
          </div>
        </div>
        <div className="stable-map-zoom" aria-label="Map zoom">
          <button type="button" aria-label="Zoom in" title="Zoom in" disabled={zoom === 2} onClick={() => setZoom(value => Math.min(2, value + .25))}><Plus size={15} /></button>
          <button type="button" aria-label="Zoom out" title="Zoom out" disabled={zoom === 1} onClick={() => setZoom(value => Math.max(1, value - .25))}><Minus size={15} /></button>
          <button type="button" aria-label="Reset zoom" title="Reset zoom" disabled={zoom === 1} onClick={() => { setZoom(1); viewport.current?.scrollTo(0, 0); }}><RotateCcw size={14} /></button>
        </div>
        {(sample || imageUnavailable) && <p className="stable-map-caption" role={imageUnavailable ? 'status' : undefined}>
          {imageUnavailable ? 'Image unavailable · schematic view' : 'Illustrative map'}
        </p>}
      </div>
      <div className="stable-map-layers" aria-label="Map layers">
        {layers.map(item => <button type="button" key={item.id} aria-pressed={layer === item.id} onClick={() => { if (onLayerChange) onLayerChange(item.id); else setLocalLayer(item.id); }}>{item.name}</button>)}
      </div>
      <div className="stable-location-list">
        <p className="stable-location-count">{matches.length} {matches.length === 1 ? 'location' : 'locations'}</p>
        {matches.map(zone => <button key={zone.id} type="button" aria-pressed={active?.id === zone.id} aria-controls={detailOpen && active?.id === zone.id ? detailId : undefined}
          className="stable-location-row" onClick={event => choose(selected === zone.id && detailOpen ? undefined : zone.id, event.currentTarget)}>
          <span className="stable-location-icon">{active?.id === zone.id ? <Check size={16} /> : <MapIcon size={16} />}</span>
          <span><strong>{zone.name}</strong><small>{zoneLabel(zone)} · {layerLabel(layer, info[zone.id]) ?? zoneStatus(zone.status)}</small></span>
          <ChevronRight size={17} className="ml-auto" aria-hidden="true" />
        </button>)}
      </div>
      {normalized && !matches.length && <p className="stable-map-empty" role="status">No locations match “{query}”.</p>}
    </div>
    {active && detailOpen && <section id={detailId} aria-label={`${active.name} details`} className="stable-zone-detail"
      data-photo={showDetailPhoto} style={{
        '--detail-left': `${Math.min(47.5, active.x + active.width + 1.3)}%`,
        '--detail-top': `${Math.min(39, Math.max(10.2, active.marker ? active.marker.y + 1 : active.y + 3))}%`,
      } as React.CSSProperties}>
      {showDetailPhoto && <div className="reference-detail-photo" style={{
        backgroundImage: `url("${imageUrl}")`, backgroundSize: '260%',
        backgroundPosition: `${active.x + active.width * .5}% ${active.y + active.height * .5}%`,
      }}>
        <span>{info[active.id]?.complete ? 'Completed' : info[active.id]?.work ? 'Ready for care' : zoneStatus(active.status)}</span>
      </div>}
      <div className="stable-zone-detail-head">
        <div><h3>{active.name}</h3><p className="stable-detail-kind">{zoneLabel(active)} · {zoneStatus(active.status)}</p></div>
        <button type="button" aria-label="Close details" title="Close details" className="stable-icon-button"
          onClick={() => { setDetailOpen(false); lastTrigger.current?.focus(); }}><X size={17} /></button>
      </div>
      {active.capacity != null && <p className="reference-zone-capacity"><b>{active.capacity}</b> <span>Capacity</span></p>}
      {active.notes && <p className="stable-zone-notes">{active.notes}</p>}
      {children(active)}
    </section>}
  </section>;
}
