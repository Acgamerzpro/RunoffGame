import React, { useMemo, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { GameMap, type MapMarker } from '../components/GameMap';
import { PlayerRow } from '../components/PlayerRow';
import {
  Banner,
  Body,
  Button,
  Card,
  Eyebrow,
  Muted,
  Pill,
  Screen,
  Title,
} from '../components/ui';
import { useLeaveGame } from '../hooks/useLeaveGame';
import { useNow } from '../hooks/useNow';
import { useRouteGuard } from '../hooks/useRouteGuard';
import { useStickyRegion } from '../hooks/useStickyRegion';
import { joinTheHunt, setSpectating } from '../lib/api';
import { errorMessage, formatAge } from '../lib/format';
import { regionFor, zoneFramePoints } from '../lib/geo';
import { useGame } from '../state/GameProvider';
import { useSession } from '../state/SessionProvider';
import { colors, radii, space } from '../theme';

export default function SpectatorScreen() {
  useRouteGuard('/spectator');

  const { game, player, live } = useGame();
  const { session } = useSession();
  const leave = useLeaveGame();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const now = useNow(2000);

  const players = useMemo(
    () =>
      Object.values(game?.players ?? {}).sort((a, b) => {
        if (a.id === game?.hostId) return -1;
        if (b.id === game?.hostId) return 1;
        return a.joinedAt - b.joinedAt;
      }),
    [game?.players, game?.hostId],
  );

  const markers: MapMarker[] = useMemo(() => {
    const list: MapMarker[] = [];
    for (const entry of players) {
      const location = live[entry.id];
      if (!location) continue;
      const color = entry.status === 'eliminated'
        ? colors.faint
        : entry.role === 'hunter'
          ? colors.hunter
          : colors.runner;
      list.push({
        id: entry.id,
        point: { lat: location.lat, lng: location.lng },
        label: entry.name,
        color,
        faded: entry.status === 'eliminated',
      });
    }
    return list;
  }, [players, live]);

  const preferredRegion = useMemo(() => {
    if (game?.zone) return regionFor(zoneFramePoints(game.zone), 0.008);
    if (markers.length > 0) return regionFor(markers.map((marker) => marker.point));
    return null;
  }, [game?.zone, markers]);
  const initialRegion = useStickyRegion(preferredRegion);

  if (!game || !player) {
    return (
      <Screen>
        <Title>Hunt not found</Title>
        <Muted style={styles.gap}>That game closed while you were out.</Muted>
        <Button label="Back to start" variant="secondary" onPress={() => void leave()} />
      </Screen>
    );
  }

  const active = game.status === 'active';
  const canHunt = active && !player.switchedToHunter;
  const latestEvent = game.events
    ? Object.values(game.events).sort((a, b) => b.at - a.at)[0]
    : undefined;

  const handleJoinHunt = () => {
    Alert.alert(
      'Join the Hunt?',
      'You become a second Hunter. Stay near a Runner for 15 seconds to start a quick-time event.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Join',
          style: 'destructive',
          onPress: () => {
            setBusy(true);
            setError(null);
            void joinTheHunt(game.code, player.id, player.name)
              .catch((caught) => setError(errorMessage(caught)))
              .finally(() => setBusy(false));
          },
        },
      ],
    );
  };

  const toggleWatch = () => {
    void setSpectating(game.code, player.id, !player.spectating).catch(() => undefined);
  };

  return (
    <Screen scroll>
      <View style={styles.topRow}>
        <Eyebrow>Spectating</Eyebrow>
        <Pill label="Out of the hunt" tone="danger" />
      </View>

      <View style={styles.mapBox}>
        <GameMap initialRegion={initialRegion} zone={game.zone} markers={markers} />
      </View>

      <View style={styles.row}>
        <Body style={styles.flex}>
          {active
            ? 'Watching live positions. Everyone is visible from here.'
            : 'The hunt is over. Nobody is reporting any more.'}
        </Body>
        <Button
          label={player.spectating ? 'Stop watching' : 'Start watching'}
          variant="ghost"
          onPress={toggleWatch}
          style={styles.smallButton}
        />
      </View>

      {latestEvent ? (
        <Banner
          tone="amber"
          title={
            latestEvent.type === 'elimination'
              ? 'Last elimination'
              : latestEvent.type === 'end'
                ? 'Hunt ended'
                : 'Latest event'
          }
          body={`${latestEvent.text} · ${formatAge(latestEvent.at, now)}`}
        />
      ) : null}

      {error ? <Banner tone="danger" title="Could not join" body={error} /> : null}

      <Card title="Players">
        {players.map((entry) => {
          const location = live[entry.id];
          return (
            <PlayerRow
              key={entry.id}
              player={entry}
              isYou={entry.id === session.playerId}
              isHost={entry.id === game.hostId}
              subtitle={
                entry.status === 'eliminated'
                  ? 'eliminated'
                  : location
                    ? `live · ${formatAge(location.at, now)}`
                    : entry.role ?? 'waiting'
              }
            />
          );
        })}
      </Card>

      <View style={styles.actions}>
        {canHunt ? (
          <Button
            label="Join the Hunt as a second Hunter"
            variant="danger"
            onPress={handleJoinHunt}
            loading={busy}
          />
        ) : null}
        <Button label="Leave" variant="secondary" onPress={() => void leave()} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: {
    marginBottom: space(4),
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: space(3),
  },
  mapBox: {
    height: 300,
    borderRadius: radii.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
  },
  flex: {
    flex: 1,
  },
  smallButton: {
    minHeight: 40,
    paddingHorizontal: space(3),
  },
  actions: {
    gap: space(2),
  },
});
