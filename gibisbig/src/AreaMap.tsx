import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { centre, loadAreas, type Area, type Lga } from './areas.ts';
import { shortState, useNear } from './ui.tsx';

export interface Pin { id: string; lat: number; lng: number; label: string; on: boolean }
export interface MapProps { value?: Area | null; onPick?: (a: Area) => void; pins?: Pin[]; onPin?: (id: string) => void; /** A tap on jobs that share one spot, so zooming in cannot part them. */ onPins?: (ids: string[]) => void; focus?: { lat: number; lng: number; zoom: number } | null }
export const loadMap = () => import('./LeafletMap.tsx');
const LeafletMap = lazy(loadMap);

/** The map is heavy, so it is only fetched when the person is about to reach it. */
export function AreaMap(props: MapProps) {
  const [ref, near] = useNear<HTMLDivElement>();
  const wait = <div ref={ref} className="map map-wait">Loading the map…</div>;
  return near ? <Suspense fallback={wait}><LeafletMap {...props} /></Suspense> : wait;
}

/** `only` asks for the state alone. */
export function AreaSelect({ value, onPick, only }: { value: Area | null; onPick: (a: Area) => void; only?: { value: string; onChange: (state: string) => void } }) {
  const [list, setList] = useState<Lga[]>([]);
  const [state, setState] = useState(value?.state ?? 'Lagos');
  const [ref, near] = useNear<HTMLDivElement>();
  useEffect(() => { if (near) loadAreas().then(setList, () => {}); }, [near]);
  useEffect(() => { if (value?.state) setState(value.state); }, [value?.state]);
  const states = useMemo(() => [...new Set(list.map((f) => f.properties.s))].sort(), [list]);
  const lgas = list.filter((f) => f.properties.s === state).sort((a, b) => a.properties.n.localeCompare(b.properties.n));
  if (only) return <div ref={ref}><label className="field" htmlFor="o-state">State<select id="o-state" value={only.value} onChange={(e) => only.onChange(e.target.value)}>{!states.length && <option value={only.value}>{shortState(only.value)}</option>}{states.map((s) => <option key={s} value={s}>{shortState(s)}</option>)}</select></label></div>;
  return (
    <div className="two" ref={ref}>
      <label className="field" htmlFor="a-state">State<select id="a-state" value={state} onChange={(e) => setState(e.target.value)}>{!states.length && <option value={state}>{shortState(state)}</option>}{states.map((s) => <option key={s} value={s}>{shortState(s)}</option>)}</select></label>
      <label className="field" htmlFor="a-lga">Area<select id="a-lga" value={value && value.state === state ? value.area : ''} onChange={(e) => { const f = lgas.find((x) => x.properties.n === e.target.value); if (f) onPick({ area: f.properties.n, state, ...centre(f) }); }}><option value="" disabled>{list.length ? 'Choose an area' : 'Loading areas…'}</option>{lgas.map((f) => <option key={f.properties.n}>{f.properties.n}</option>)}</select></label>
    </div>
  );
}
