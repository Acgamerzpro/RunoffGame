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
import { useQte } from '../hooks/useQte';
import { QteChallenge } from '../components/QteChallenge';
import { useRouteGuard } from '../hooks/useRouteGuard';
import { useStickyRegion } from '../hooks/useStickyRegion';
import {
  broadcastFeed,
  eliminateRunner,
} from '../lib/api';
import { formatAge, formatClock } from '../lib/format';
import { haversineMeters, regionFor, zoneFramePoints } from '../lib/geo';
import { useGame } from '../state/GameProvider';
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
    <HunterView game={game} player={player} feed={feed} />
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

  const qte = useQte({ enabled: true, player });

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

          {qte.nearSeconds > 0 ? (
            <Banner
              tone="amber"
              title="Nearby contact"
              body={`Stay near for ${Math.max(0, 15 - qte.nearSeconds)} s to trigger a quick-time event.`}
            />
          ) : null}

          {qte.error ? <Banner tone="danger" title="Bluetooth" body={qte.error} /> : null}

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
            <Stat label="Last report" value={lastReportAt ? formatAge(lastReportAt, now) : '—'} />
            <Stat
              label="Nearby"
              value={qte.nearSeconds > 0 ? `${qte.nearSeconds}s` : 'No'}
              tone={qte.nearSeconds > 0 ? colors.accentText : colors.text}
            />
          </View>

          <Muted style={styles.sheetNote}>
            Your position is sent to the Hunter every{' '}
            {game.settings.broadcastMinutes} minutes. Stay inside the zone.
          </Muted>
        </View>
      </SafeAreaView>
      {qte.active ? (
        <QteChallenge
          onResult={(result) => qte.submitResult(result)}
        />
      ) : null}
    </View>
  );
}

/* ----------------------------------------------------------------- hunter */

function HunterView({
  game,
  player,
  feed,
}: {
  game: Game;
  player: Player;
  feed: Record<string, FeedEntry>;
}) {
  const leave = useLeaveGame();
  const qte = useQte({ enabled: true, player });
  const { position, error } = usePlayerLocation({
    code: game.code,
    playerId: player.id,
    role: 'hunter',
    status: player.status,
    enabled: true,
  });

  const now = useNow(1000);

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
          {qte.nearSeconds > 0 ? (
            <Banner
              tone="amber"
              title="Nearby contact"
              body={`Stay near for ${Math.max(0, 15 - qte.nearSeconds)} s to trigger a quick-time event.`}
            />
          ) : null}
          {qte.error ? <Banner tone="danger" title="Bluetooth" body={qte.error} /> : null}
          {error ? <Banner tone="danger" title="Location error" body={error} /> : null}

          <View style={styles.statsRow}>
            <Stat
              label="Closest report"
              value={nearest ? `${Math.round(nearest.distanceM)} m` : '—'}
            />
            <Stat label="Runners" value={`${alive}`} />
            <Stat
              label="Nearby"
              value={qte.nearSeconds > 0 ? `${qte.nearSeconds}s` : 'No'}
              tone={qte.nearSeconds > 0 ? colors.accentText : colors.text}
            />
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

          <Muted style={styles.sheetNote}>
            Runners report every {game.settings.broadcastMinutes} minutes. Stay
            near a Runner for 15 seconds to start a quick-time event. Win it to
            catch them.
          </Muted>
        </View>
      </SafeAreaView>
      {qte.active ? (
        <QteChallenge
          onResult={(result) => qte.submitResult(result)}
        />
      ) : null}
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
