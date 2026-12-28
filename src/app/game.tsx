import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GameMap, type MapMarker } from '../components/GameMap';
import {
  Banner,
  Button,
  Eyebrow,
  Muted,
  Pill,
  Stat,
} from '../components/ui';
import { useBoundaryWatch } from '../hooks/useBoundaryWatch';
import { useLeaveGame } from '../hooks/useLeaveGame';
import { useNow } from '../hooks/useNow';
import { usePlayerLocation } from '../hooks/usePlayerLocation';
import { useProximityWatch } from '../hooks/useProximityWatch';
import { useRouteGuard } from '../hooks/useRouteGuard';
import { useStickyRegion } from '../hooks/useStickyRegion';
import {
  broadcastFeed,
  eliminateRunner,
  firePing,
  type PingResult,
} from '../lib/api';
import { errorMessage, formatAge, formatClock } from '../lib/format';
import { haversineMeters, regionFor, zoneFramePoints } from '../lib/geo';
import { notify } from '../lib/notifications';
import { useGame } from '../state/GameProvider';
import { useSession } from '../state/SessionProvider';
import { colors, radii, space } from '../theme';
import type {
  FeedEntry,
  Game,
  LiveLocation,
  Player,
} from '../types';

export default function GameScreen() {
  useRouteGuard('/game');

  const { game, player, live, feed } = useGame();

  if (!game || !player || !player.role) {
    return (
      <SafeAreaView style={styles.loading}>
        <Muted>Syncing the hunt…</Muted>
      </SafeAreaView>
    );
  }

  return player.role === 'hunter' ? (
    <HunterView game={game} player={player} live={live} feed={feed} />
  ) : (
    <RunnerView game={game} player={player} live={live} />
  );
}

/* ---------------------------------------------------------------- runner */

function RunnerView({
  game,
  player,
  live,
}: {
  game: Game;
  player: Player;
  live: Record<string, LiveLocation>;
}) {
  const leave = useLeaveGame();
  const { position, permission, error } = usePlayerLocation({
    code: game.code,
    playerId: player.id,
    role: 'runner',
    status: player.status,
    enabled: true,
  });

  const [lastReportAt, setLastReportAt] = useState<number | null>(null);
  const lastReportRef = useRef(0);

  const eliminate = useCallback(() => {
    void eliminateRunner(game.code, player, 'boundary').catch(() => undefined);
  }, [game.code, player]);

  const boundary = useBoundaryWatch({
    enabled: true,
    zone: game.zone,
    position,
    graceSec: game.settings.boundaryGraceSec,
    onEliminate: eliminate,
  });

  const hunter = useMemo<LiveLocation | null>(() => {
    if (game.hunterId && live[game.hunterId]) return live[game.hunterId];
    const found = Object.values(live).find((entry) => entry.role === 'hunter');
    return found ?? null;
  }, [game.hunterId, live]);

  const proximity = useProximityWatch({
    enabled: true,
    myPosition: position,
    hunter,
    radiusM: game.settings.proximityM,
    minutes: game.settings.proximityMinutes,
  });

  // The 10-minute report to the Hunter. First one goes out on arrival.
  useEffect(() => {
    if (!position) return;
    const now = Date.now();
    if (now - lastReportRef.current < game.settings.broadcastMinutes * 60_000) {
      return;
    }
    lastReportRef.current = now;
    void broadcastFeed(game.code, player.id, position)
      .then(() => setLastReportAt(now))
      .catch(() => undefined);
  }, [position, game.code, game.settings.broadcastMinutes, player.id]);

  const preferredRegion = useMemo(() => {
    if (position) return regionFor([{ lat: position.latitude, lng: position.longitude }], 0.006);
    if (game.zone) return regionFor(zoneFramePoints(game.zone), 0.008);
    return null;
  }, [position, game.zone]);
  const initialRegion = useStickyRegion(preferredRegion);

  const markers: MapMarker[] = position
    ? [
        {
          id: 'me',
          point: { lat: position.latitude, lng: position.longitude },
          label: 'You',
          color: colors.runner,
        },
      ]
    : [];

  const now = useNow(1000);
  const startedAt = game.startedAt ?? now;
  const remaining = Math.max(
    0,
    startedAt + game.settings.durationMinutes * 60_000 - now,
  );

  const pingsLeft = Math.max(
    0,
    game.settings.pingCount - (game.pings?.used ?? 0),
  );

  const confirmLeave = () => {
    Alert.alert('Leave the hunt?', 'Your role stays, but you stop reporting.', [
      { text: 'Stay', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: () => void leave() },
    ]);
  };

  return (
    <View style={styles.root}>
      <GameMap
        initialRegion={initialRegion}
        zone={game.zone}
        markers={markers}
        style={StyleSheet.absoluteFill}
      />
      <SafeAreaView style={styles.overlay} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <Pill label="Runner" tone="runner" />
          <View style={styles.topMeta}>
            <Text style={styles.timer}>{formatClock(remaining)}</Text>
            <Muted style={styles.timerHint}>left</Muted>
          </View>
          <Pressable onPress={confirmLeave} hitSlop={12}>
            <Text style={styles.leave}>Leave</Text>
          </Pressable>
        </View>

        <View style={styles.spacer} />

        <View style={styles.sheet}>
          {boundary.outside ? (
            <Banner
              tone="danger"
              title={`Out of the zone · ${boundary.secondsLeft ?? 0}s`}
              body="Turn around. Stay out and you are eliminated."
            />
          ) : null}

          {proximity.inRange ? (
            <Banner
              tone="amber"
              title="The Hunter is close"
              body={
                proximity.warned
                  ? 'Too long in range. Move away now.'
                  : `Close for ${formatClock(proximity.togetherMs)}. ${Math.max(
                      0,
                      Math.ceil(
                        game.settings.proximityMinutes -
                          proximity.togetherMs / 60_000,
                      ),
                    )} min until a warning.`
              }
            />
          ) : null}

          {permission === 'denied' ? (
            <Banner
              tone="danger"
              title="No location"
              body="Runoff needs location access to keep you in the hunt."
            />
          ) : null}
          {error ? <Banner tone="danger" title="Location error" body={error} /> : null}

          <View style={styles.statsRow}>
            <Stat
              label="In zone"
              value={boundary.outside ? 'No' : 'Yes'}
              tone={boundary.outside ? colors.accentText : colors.text}
            />
            <Stat
              label="Last report"
              value={lastReportAt ? formatAge(lastReportAt, now) : '—'}
            />
            <Stat label="Hunter pings" value={`${pingsLeft} left`} />
          </View>

          <Muted style={styles.sheetNote}>
            Your position is sent to the Hunter every{' '}
            {game.settings.broadcastMinutes} minutes. Stay inside the zone.
          </Muted>
        </View>
      </SafeAreaView>
    </View>
  );
}

/* ----------------------------------------------------------------- hunter */

function HunterView({
  game,
  player,
  live,
  feed,
}: {
  game: Game;
  player: Player;
  live: Record<string, LiveLocation>;
  feed: Record<string, FeedEntry>;
}) {
  const leave = useLeaveGame();
  const { session } = useSession();
  const { position, error } = usePlayerLocation({
    code: game.code,
    playerId: player.id,
    role: 'hunter',
    status: player.status,
    enabled: true,
  });

  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PingResult | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const now = useNow(1000);
  const pingsUsed = game.pings?.used ?? 0;
  const pingsLeft = Math.max(0, game.settings.pingCount - pingsUsed);

  const runners = useMemo(
    () =>
      Object.values(game.players ?? {})
        .filter((entry) => entry.role === 'runner')
        .sort((a, b) => Number(a.status === 'eliminated') - Number(b.status === 'eliminated')),
    [game.players],
  );

  const preferredRegion = useMemo(() => {
    if (position) {
      return regionFor(
        [{ lat: position.latitude, lng: position.longitude }],
        0.006,
      );
    }
    if (game.zone) return regionFor(zoneFramePoints(game.zone), 0.01);
    return null;
  }, [position, game.zone]);
  const initialRegion = useStickyRegion(preferredRegion);

  const markers: MapMarker[] = useMemo(() => {
    const list: MapMarker[] = [];
    for (const runner of runners) {
      const entry = feed[runner.id];
      if (!entry) continue;
      list.push({
        id: runner.id,
        point: { lat: entry.lat, lng: entry.lng },
        label: runner.name,
        color: runner.status === 'active' ? colors.runner : colors.faint,
        faded: runner.status !== 'active',
      });
    }
    if (position) {
      list.push({
        id: 'me',
        point: { lat: position.latitude, lng: position.longitude },
        label: 'You',
        color: colors.hunter,
      });
    }
    return list;
  }, [runners, feed, position]);

  const startedAt = game.startedAt ?? now;
  const remaining = Math.max(
    0,
    startedAt + game.settings.durationMinutes * 60_000 - now,
  );

  const doPing = async () => {
    if (!position) {
      setFailure('Waiting for your GPS fix.');
      return;
    }
    setBusy(true);
    setFailure(null);
    setResult(null);
    try {
      const outcome = await firePing({
        code: game.code,
        hunterId: player.id,
        hunterName: session.name || player.name,
        position,
        players: game.players ?? {},
        live,
        settings: game.settings,
      });
      setResult(outcome);
      if (outcome.hit) {
        void notify('Ping hit', `${outcome.hit.name} is out of the hunt.`);
      } else {
        void notify('Ping missed', 'Nothing was in range.');
      }
    } catch (caught) {
      setFailure(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  const handlePing = () => {
    if (pingsLeft <= 0) {
      setFailure('No pings left. You have to hunt by proximity now.');
      return;
    }
    if (!position) {
      setFailure('Wait for a GPS fix before you ping.');
      return;
    }
    Alert.alert(
      'Fire a ping?',
      `${pingsLeft} of ${game.settings.pingCount} left. Anyone within ${Math.round(
        game.settings.pingRadiusM,
      )} m is eliminated.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Ping', style: 'destructive', onPress: () => void doPing() },
      ],
    );
  };

  const confirmLeave = () => {
    Alert.alert('Leave the hunt?', 'The hunt continues without you.', [
      { text: 'Stay', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: () => void leave() },
    ]);
  };

  const nearest = useMemo(() => {
    if (!position) return null;
    let best: { name: string; distanceM: number } | null = null;
    for (const runner of runners) {
      if (runner.status !== 'active') continue;
      const entry = feed[runner.id];
      if (!entry) continue;
      const distanceM = haversineMeters(
        { lat: position.latitude, lng: position.longitude },
        { lat: entry.lat, lng: entry.lng },
      );
      if (!best || distanceM < best.distanceM) {
        best = { name: runner.name, distanceM };
      }
    }
    return best;
  }, [position, runners, feed]);

  const alive = runners.filter((entry) => entry.status === 'active').length;

  return (
    <View style={styles.root}>
      <GameMap
        initialRegion={initialRegion}
        zone={game.zone}
        markers={markers}
        style={StyleSheet.absoluteFill}
      />
      <SafeAreaView style={styles.overlay} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <Pill label="Hunter" tone="hunter" />
          <View style={styles.topMeta}>
            <Text style={styles.timer}>{formatClock(remaining)}</Text>
            <Muted style={styles.timerHint}>{alive} running</Muted>
          </View>
          <Pressable onPress={confirmLeave} hitSlop={12}>
            <Text style={styles.leave}>Leave</Text>
          </Pressable>
        </View>

        <View style={styles.spacer} />

        <View style={styles.sheet}>
          {result ? (
            <Banner
              tone={result.hit ? 'danger' : 'amber'}
              title={result.hit ? `${result.hit.name} is out` : 'Ping missed'}
              body={
                result.hit
                  ? `Caught at ${Math.round(result.distanceM ?? 0)} m. ${result.pingsLeft} pings left.`
                  : `Nobody within ${Math.round(game.settings.pingRadiusM)} m. ${result.pingsLeft} pings left.`
              }
            />
          ) : null}
          {failure ? <Banner tone="amber" title="Hold on" body={failure} /> : null}
          {error ? <Banner tone="danger" title="Location error" body={error} /> : null}

          <View style={styles.statsRow}>
            <Stat label="Pings" value={`${pingsLeft}`} tone={colors.accentText} />
            <Stat
              label="Closest report"
              value={nearest ? `${Math.round(nearest.distanceM)} m` : '—'}
            />
            <Stat label="Runners" value={`${alive}`} />
          </View>

          <Eyebrow>Last reports</Eyebrow>
          {runners.length === 0 ? (
            <Muted>No runners in this hunt.</Muted>
          ) : (
            runners.map((runner) => {
              const entry = feed[runner.id];
              return (
                <View key={runner.id} style={styles.feedRow}>
                  <View
                    style={[
                      styles.feedDot,
                      {
                        backgroundColor:
                          runner.status === 'active' ? colors.runner : colors.faint,
                      },
                    ]}
                  />
                  <Text style={styles.feedName} numberOfLines={1}>
                    {runner.name}
                  </Text>
                  <Muted style={styles.feedAge}>
                    {runner.status === 'active'
                      ? formatAge(entry?.at, now)
                      : 'eliminated'}
                  </Muted>
                </View>
              );
            })
          )}

          <Button
            label={
              pingsLeft > 0
                ? `PING · ${pingsLeft} left`
                : 'No pings left'
            }
            variant="danger"
            onPress={handlePing}
            loading={busy}
            disabled={pingsLeft <= 0}
          />

          <Muted style={styles.sheetNote}>
            Runners report every {game.settings.broadcastMinutes} minutes. Close
            contact for {game.settings.proximityMinutes} minutes makes their
            phone warn them.
          </Muted>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: space(4),
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space(3),
    paddingTop: space(2),
    paddingHorizontal: space(1),
  },
  topMeta: {
    alignItems: 'center',
    gap: 0,
  },
  timer: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 0.5,
    color: colors.text,
  },
  timerHint: {
    fontSize: 10,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  leave: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.muted,
  },
  spacer: {
    flex: 1,
  },
  sheet: {
    gap: space(3),
    padding: space(4),
    marginBottom: space(2),
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: 'rgba(0, 0, 0, 0.94)',
  },
  statsRow: {
    flexDirection: 'row',
    gap: space(3),
  },
  sheetNote: {
    fontSize: 12,
    color: colors.faint,
  },
  feedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(2),
  },
  feedDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  feedName: {
    flex: 1,
    fontSize: 14,
  },
  feedAge: {
    fontSize: 12,
  },
});
