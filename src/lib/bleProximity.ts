import * as Ble from 'munim-bluetooth';
import { Platform } from 'react-native';
import type { PlayerRole } from '../types';

/**
 * Runoff uses a different BLE service UUID per role. A hunter advertises the
 * hunter UUID and scans for the runner UUID, and the other way round. This
 * avoids reading the peer's local name, which Android may split between the
 * primary advertisement and the scan response.
 */
export const RUNOFF_HUNTER_SERVICE_UUID =
  '6f1c2a90-4a3b-4c5d-9e8f-0a1b2c3d4e50';
export const RUNOFF_RUNNER_SERVICE_UUID =
  '6f1c2a90-4a3b-4c5d-9e8f-0a1b2c3d4e51';

/** Kept for callers that only need one Runoff service UUID. */
export const RUNOFF_SERVICE_UUID = RUNOFF_HUNTER_SERVICE_UUID;

/** Bonjour service type for Apple Multipeer (Wi-Fi / AWDL) discovery on iOS. */
const MULTIPEER_SERVICE = 'munim-mesh';

/** Local name prefix that marks a Runoff phone. */
const NAME_PREFIX = 'runoff-';

/** A peer counts as "near" while it was seen within this window. */
const NEAR_GAP_MS = 5000;

/** How long two phones must stay near before the QTE starts. */
export const QTE_TRIGGER_MS = 15_000;

type Args = {
  role: PlayerRole;
  /** Seconds the closest peer has been near, 0 when nobody is near. */
  onProgress: (secondsNear: number) => void;
  /** Called once when a peer has been near for QTE_TRIGGER_MS. */
  onNear: () => void;
  /** Called when Bluetooth and Wi-Fi discovery are both unavailable. */
  onUnavailable?: (reason: string) => void;
};

type Peer = {
  firstSeenAt: number;
  lastSeenAt: number;
  /** Multipeer peers stay in the list until the OS reports them lost. */
  persistent: boolean;
};

function opposite(role: PlayerRole): PlayerRole {
  return role === 'hunter' ? 'runner' : 'hunter';
}

function roleFromName(name: string | undefined): PlayerRole | null {
  if (!name || !name.startsWith(NAME_PREFIX)) return null;
  const rest = name.slice(NAME_PREFIX.length);
  if (rest.startsWith('hunter')) return 'hunter';
  if (rest.startsWith('runner')) return 'runner';
  return null;
}

function roleFromDiscoveryInfo(info: Ble.MultipeerPeer['discoveryInfo']): PlayerRole | null {
  const entry = info?.find((item) => item.key === 'role');
  if (entry?.value === 'hunter' || entry?.value === 'runner') return entry.value;
  return null;
}

/**
 * Starts advertising and scanning over Bluetooth Low Energy, plus Apple
 * Multipeer (Wi-Fi) on iOS. Resolves with a stop function. Never throws: when
 * no transport is available the returned stop function is a no-op and
 * `onUnavailable` explains why.
 */
export async function startBleProximity({
  role,
  onProgress,
  onNear,
  onUnavailable,
}: Args): Promise<() => void> {
  if (Platform.OS === 'web') {
    onUnavailable?.('Nearby discovery is not available on the web.');
    return () => undefined;
  }

  let stopped = false;
  let bleActive = false;
  let wifiActive = false;
  let bleError: string | null = null;
  let removeScan: (() => void) | null = null;
  let removePeerFound: (() => void) | null = null;
  let removePeerLost: (() => void) | null = null;
  let tick: ReturnType<typeof setInterval> | null = null;

  // key -> peer. BLE keys are device ids, Multipeer keys are `mp:<id>`.
  const peers = new Map<string, Peer>();

  const touch = (key: string, persistent: boolean) => {
    const now = Date.now();
    const existing = peers.get(key);
    if (existing) {
      existing.lastSeenAt = now;
      return;
    }
    peers.set(key, { firstSeenAt: now, lastSeenAt: now, persistent });
  };

  const cleanup = () => {
    if (stopped) return;
    stopped = true;
    if (tick) clearInterval(tick);
    removeScan?.();
    removePeerFound?.();
    removePeerLost?.();
    if (bleActive) {
      try {
        Ble.stopScan();
      } catch {
        // Already stopped.
      }
      try {
        Ble.stopAdvertising();
      } catch {
        // Already stopped.
      }
    }
    if (wifiActive) {
      try {
        Ble.stopMultipeerSession();
      } catch {
        // Already stopped.
      }
    }
  };

  const reportUnavailable = () => {
    if (stopped) return;
    if (bleActive || wifiActive) return;
    onUnavailable?.(bleError ?? 'Nearby discovery is not available.');
  };

  // ---- Wi-Fi discovery (iOS only, through Apple Multipeer Connectivity) ----
  const startWifi = async () => {
    if (Platform.OS !== 'ios') return;
    try {
      const access = await Ble.requestLocalNetworkPermission();
      if (access === 'denied') return;
      Ble.startMultipeerSession({
        serviceType: MULTIPEER_SERVICE,
        displayName: `${NAME_PREFIX}${role}`,
        discoveryInfo: [{ key: 'role', value: role }],
      });
      wifiActive = true;
      removePeerFound = Ble.addEventListener('multipeerPeerFound', (peer) => {
        if (stopped) return;
        const peerRole = roleFromDiscoveryInfo(peer.discoveryInfo);
        if (peerRole !== opposite(role)) return;
        touch(`mp:${peer.id}`, true);
      });
      removePeerLost = Ble.addEventListener('multipeerPeerLost', (event) => {
        peers.delete(`mp:${event.peerId}`);
      });
    } catch {
      // Multipeer is a bonus channel; BLE still runs.
    }
  };

  // ---- Bluetooth discovery (BLE, both platforms) ----
  const startBle = async () => {
    try {
      const granted = await Ble.requestBluetoothPermission(['scan', 'connect', 'advertise']);
      if (!granted) {
        bleError = 'Bluetooth permission is needed to find nearby players.';
        return;
      }

      let enabled = await Ble.isBluetoothEnabled();
      if (!enabled) enabled = await Ble.requestEnable();
      if (!enabled) {
        bleError = 'Turn Bluetooth on to find nearby players.';
        return;
      }

      // Advertise as a Runoff phone of this role. Scan for the opposite role.
      const advertiseUuid =
        role === 'hunter'
          ? RUNOFF_HUNTER_SERVICE_UUID
          : RUNOFF_RUNNER_SERVICE_UUID;
      const scanUuid =
        role === 'hunter'
          ? RUNOFF_RUNNER_SERVICE_UUID
          : RUNOFF_HUNTER_SERVICE_UUID;

      Ble.startAdvertising({
        serviceUUIDs: [advertiseUuid],
        localName: `${NAME_PREFIX}${role}`,
      });
      bleActive = true;

      removeScan = Ble.addScanResultsListener(
        (devices) => {
          if (stopped) return;
          for (const device of devices) {
            // The scan is filtered to the opposite role's UUID, so every
            // result is a nearby Runoff phone we care about.
            touch(device.id, false);
          }
        },
        { batchIntervalMs: 200 },
      );

      Ble.startScan({
        serviceUUIDs: [scanUuid],
        allowDuplicates: true,
        scanMode: 'lowLatency',
      });
    } catch (caught) {
      bleActive = false;
      bleError = caught instanceof Error ? caught.message : 'Bluetooth is not available.';
    }
  };

  await Promise.all([startBle(), startWifi()]);
  reportUnavailable();

  if (!bleActive && !wifiActive) return cleanup;

  let fired = false;
  tick = setInterval(() => {
    if (stopped) return;
    const now = Date.now();
    let longest = 0;
    for (const [id, peer] of peers) {
      if (peer.persistent) {
        peer.lastSeenAt = now;
      } else if (now - peer.lastSeenAt > NEAR_GAP_MS) {
        peers.delete(id);
        continue;
      }
      longest = Math.max(longest, now - peer.firstSeenAt);
    }
    onProgress(Math.floor(longest / 1000));
    if (!fired && longest >= QTE_TRIGGER_MS) {
      fired = true;
      onNear();
    }
  }, 500);

  return cleanup;
}
