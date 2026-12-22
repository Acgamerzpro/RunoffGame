import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import { databaseURL } from '../config';
import type { PlayerRole } from '../types';

export const BACKGROUND_LOCATION_TASK = 'runoff-background-location';

const TARGET_KEY = 'runoff.backgroundTarget.v1';

type BackgroundTarget = { code: string; playerId: string; role: PlayerRole | null };

async function readTarget(): Promise<BackgroundTarget | null> {
  try {
    const raw = await AsyncStorage.getItem(TARGET_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as BackgroundTarget;
  } catch {
    return null;
  }
}

/**
 * Writes a location straight to the Realtime Database with REST, so a headless
 * background task does not need the Firebase JS SDK to be re-initialised.
 */
async function pushLive(target: BackgroundTarget, coords: Location.LocationObjectCoords): Promise<void> {
  if (!databaseURL) return;
  try {
    await fetch(`${databaseURL}/live/${target.code}/${target.playerId}.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lat: coords.latitude,
        lng: coords.longitude,
        at: Date.now(),
        role: target.role,
        status: 'active',
        accuracy: coords.accuracy ?? null,
      }),
    });
  } catch {
    // Offline in a tunnel: the next update will retry.
  }
}

if (Platform.OS !== 'web') {
  TaskManager.defineTask(BACKGROUND_LOCATION_TASK, async ({ data, error }) => {
    if (error) return;
    const payload = data as { locations?: Location.LocationObject[] } | undefined;
    const locations = payload?.locations;
    if (!locations || locations.length === 0) return;
    const target = await readTarget();
    if (!target) return;
    await pushLive(target, locations[locations.length - 1].coords);
  });
}

export async function startBackgroundLocation(
  code: string,
  playerId: string,
  role: PlayerRole | null,
): Promise<void> {
  if (!databaseURL || Platform.OS === 'web') return;
  try {
    const foreground = await Location.getForegroundPermissionsAsync();
    if (!foreground.granted) return;
    const background = await Location.requestBackgroundPermissionsAsync();
    await AsyncStorage.setItem(TARGET_KEY, JSON.stringify({ code, playerId, role }));
    if (!background.granted) return;

    const alreadyRunning = await Location.hasStartedLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
    if (alreadyRunning) await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);

    await Location.startLocationUpdatesAsync(BACKGROUND_LOCATION_TASK, {
      accuracy: Location.Accuracy.High,
      timeInterval: 20_000,
      distanceInterval: 10,
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
      activityType: Location.ActivityType.Fitness,
      foregroundService: {
        notificationTitle: 'Runoff is live',
        notificationBody: 'Your position is part of the hunt.',
        notificationColor: '#AC0707',
        killServiceOnDestroy: false,
      },
    });
  } catch {
    // Expo Go on Android has no foreground service; a dev build is required.
  }
}

export async function stopBackgroundLocation(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await AsyncStorage.removeItem(TARGET_KEY);
    if (await Location.hasStartedLocationUpdatesAsync(BACKGROUND_LOCATION_TASK)) {
      await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
    }
  } catch {
    // Nothing to stop.
  }
}
