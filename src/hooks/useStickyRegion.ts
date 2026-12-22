import { useRef } from 'react';
import { FALLBACK_REGION } from '../lib/geo';
import type { MapRegion } from '../types';

/**
 * A map's first good frame. Screens pass the best region they have once GPS
 * locks on; the map keeps using it so it never jumps under the player.
 */
export function useStickyRegion(preferred: MapRegion | null): MapRegion {
  const ref = useRef<MapRegion | null>(null);
  if (!ref.current && preferred) ref.current = preferred;
  return ref.current ?? FALLBACK_REGION;
}
