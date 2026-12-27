import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { armDisconnect, writeLive } from '../lib/api';
import { startBackgroundLocation, stopBackgroundLocation } from '../lib/backgroundLocation';
import type { PlayerRole, PlayerStatus, Position } from '../types';

type Args = {
  code: string | null;
  playerId: string;
  role: PlayerRole | null;
  status: PlayerStatus;
  enabled: boolean;
};

export type LocationState = {
  position: Position | null;
  permission: 'unknown' | 'granted' | 'denied';
  error: string | null;
};

function toPosition(location: Location.LocationObject): Position {
  return {
    latitude: location.coords.latitude,
    longitude: location.coords.longitude,
    accuracy: location.coords.accuracy ?? null,
  };
}

/**
 * Watches the device position and publishes it to `live/{code}/{playerId}`.
 * Used by both roles: the Hunter's live position is what lets a Runner know
 * how close they are, and vice versa.
 */
export function usePlayerLocation({ code, playerId, role, status, enabled }: Args): LocationState {
  const [position, setPosition] = useState<Position | null>(null);
  const [permission, setPermission] = useState<LocationState['permission']>('unknown');
  const [error, setError] = useState<string | null>(null);

  const roleRef = useRef(role);
  roleRef.current = role;
  const statusRef = useRef(status);
  statusRef.current = status;

  useEffect(() => {
    if (!enabled || !code) return;
    let cancelled = false;
    let subscription: Location.LocationSubscription | null = null;

    (async () => {
      try {
        const permissionResponse = await Location.requestForegroundPermissionsAsync();
        if (cancelled) return;
        if (!permissionResponse.granted) {
          setPermission('denied');
          return;
        }
        setPermission('granted');
        setError(null);

        const lastKnown = await Location.getLastKnownPositionAsync({
          maxAge: 60_000,
          requiredAccuracy: 500,
        });
        if (lastKnown && !cancelled) setPosition(toPosition(lastKnown));

        subscription = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            timeInterval: 8000,
            distanceInterval: 4,
          },
          (next) => {
            const pos = toPosition(next);
            setPosition(pos);
            setError(null);
            void writeLive(code, playerId, roleRef.current, statusRef.current, pos).catch(
              () => undefined,
            );
          },
        );
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'Location is unavailable.');
      }
    })();

    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [enabled, code, playerId]);

  useEffect(() => {
    if (!enabled || !code) return;
    void armDisconnect(code, playerId).catch(() => undefined);
  }, [enabled, code, playerId]);

  useEffect(() => {
    if (!enabled || !code) return;
    void startBackgroundLocation(code, playerId, role);
    return () => {
      void stopBackgroundLocation();
    };
  }, [enabled, code, playerId, role]);

  // A failed watch still leaves a usable fix from the background task or the
  // last known position, so only surface the error when there is no position.
  return { position, permission, error: position ? null : error };
}
