import { useEffect, useRef, useState } from 'react';
import { isInsideZone, toGeoPoint } from '../lib/geo';
import { notify } from '../lib/notifications';
import type { Position, Zone } from '../types';
import { useNow } from './useNow';

type Args = {
  enabled: boolean;
  zone: Zone | null | undefined;
  position: Position | null;
  graceSec: number;
  onEliminate: () => void;
};

export type BoundaryState = {
  outside: boolean;
  secondsLeft: number | null;
};

/**
 * Crossing the boundary is a warning; staying out past the grace period is an
 * elimination. Evaluating every second means a runner can turn around and be
 * safe again.
 */
export function useBoundaryWatch({
  enabled,
  zone,
  position,
  graceSec,
  onEliminate,
}: Args): BoundaryState {
  const [outsideSince, setOutsideSince] = useState<number | null>(null);
  const now = useNow(1000);

  const positionRef = useRef(position);
  positionRef.current = position;
  const zoneRef = useRef(zone);
  zoneRef.current = zone;
  const graceRef = useRef(graceSec);
  graceRef.current = graceSec;
  const eliminateRef = useRef(onEliminate);
  eliminateRef.current = onEliminate;
  const firedRef = useRef(false);
  const outsideSinceRef = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled) {
      outsideSinceRef.current = null;
      firedRef.current = false;
      setOutsideSince(null);
      return;
    }

    const tick = () => {
      const pos = positionRef.current;
      const currentZone = zoneRef.current;
      if (!pos || !currentZone) return;
      const inside = isInsideZone(currentZone, toGeoPoint(pos));

      if (inside) {
        if (outsideSinceRef.current !== null) {
          outsideSinceRef.current = null;
          setOutsideSince(null);
          void notify('Back inside', 'You are in the zone again.');
        }
        return;
      }

      if (outsideSinceRef.current === null) {
        const started = Date.now();
        outsideSinceRef.current = started;
        setOutsideSince(started);
        void notify(
          'You left the zone',
          `Get back inside in ${Math.round(graceRef.current)} seconds or you are out.`,
        );
        return;
      }

      if (!firedRef.current && Date.now() - outsideSinceRef.current >= graceRef.current * 1000) {
        firedRef.current = true;
        eliminateRef.current();
      }
    };

    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [enabled]);

  if (!enabled || outsideSince == null) return { outside: false, secondsLeft: null };

  const remaining = Math.max(0, graceSec - (now - outsideSince) / 1000);
  return { outside: true, secondsLeft: Math.ceil(remaining) };
}
