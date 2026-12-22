import { useEffect, useRef, useState } from 'react';
import { haversineMeters, toGeoPoint } from '../lib/geo';
import { notify } from '../lib/notifications';
import { playProximityCue } from '../lib/proximityAudio';
import type { LiveLocation, Position } from '../types';

type Args = {
  enabled: boolean;
  myPosition: Position | null;
  hunter: LiveLocation | null;
  radiusM: number;
  minutes: number;
};

export type ProximityState = {
  inRange: boolean;
  togetherMs: number;
  warned: boolean;
};

/**
 * A Runner's phone listens for the Hunter. Five uninterrupted minutes inside
 * `proximityM` plays the faint warning; separating resets it.
 */
export function useProximityWatch({
  enabled,
  myPosition,
  hunter,
  radiusM,
  minutes,
}: Args): ProximityState {
  const [togetherMs, setTogetherMs] = useState(0);
  const [warned, setWarned] = useState(false);

  const myRef = useRef(myPosition);
  myRef.current = myPosition;
  const hunterRef = useRef(hunter);
  hunterRef.current = hunter;
  const radiusRef = useRef(radiusM);
  radiusRef.current = radiusM;
  const minutesRef = useRef(minutes);
  minutesRef.current = minutes;
  const startedRef = useRef<number | null>(null);
  const warnedRef = useRef(false);

  useEffect(() => {
    if (!enabled) {
      startedRef.current = null;
      warnedRef.current = false;
      setTogetherMs(0);
      setWarned(false);
      return;
    }

    const tick = () => {
      const mine = myRef.current;
      const theirs = hunterRef.current;
      if (!mine || !theirs) return;

      const distance = haversineMeters(toGeoPoint(mine), { lat: theirs.lat, lng: theirs.lng });
      const radius = radiusRef.current;

      if (distance <= radius) {
        if (startedRef.current === null) startedRef.current = Date.now();
        const elapsed = Date.now() - startedRef.current;
        setTogetherMs(elapsed);

        if (!warnedRef.current && elapsed >= minutesRef.current * 60_000) {
          warnedRef.current = true;
          setWarned(true);
          void playProximityCue();
          void notify('The Hunter is close', 'They have been near you for a while. Move.');
        }
        return;
      }

      // Hysteresis: a step outside the radius does not instantly reset the clock.
      if (distance > radius * 1.5 && startedRef.current !== null) {
        startedRef.current = null;
        warnedRef.current = false;
        setTogetherMs(0);
        setWarned(false);
      }
    };

    tick();
    const id = setInterval(tick, 5000);
    return () => clearInterval(id);
  }, [enabled]);

  return { inRange: togetherMs > 0, togetherMs, warned };
}
