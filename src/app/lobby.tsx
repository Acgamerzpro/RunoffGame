import React, { useMemo, useState } from 'react';
import { Alert, Share, StyleSheet, View } from 'react-native';
import { GameMap } from '../components/GameMap';
import { PlayerRow } from '../components/PlayerRow';
import { ZoneEditor } from '../components/ZoneEditor';
import {
  Banner,
  Body,
  Button,
  Card,
  Eyebrow,
  Mono,
  Muted,
  Screen,
  Title,
} from '../components/ui';
import { useLeaveGame } from '../hooks/useLeaveGame';
import { useRouteGuard } from '../hooks/useRouteGuard';
import { useStickyRegion } from '../hooks/useStickyRegion';
import { setZone, startGame } from '../lib/api';
import { errorMessage, formatMinutes } from '../lib/format';
import { regionFor, zoneFramePoints, zoneIsValid } from '../lib/geo';
import { useGame } from '../state/GameProvider';
import { useSession } from '../state/SessionProvider';
import { colors, radii, space } from '../theme';
import type { Zone } from '../types';

export default function LobbyScreen() {
  useRouteGuard('/lobby');

  const { game, player, isHost } = useGame();
  const { session } = useSession();
  const leave = useLeaveGame();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const players = useMemo(
    () =>
      Object.values(game?.players ?? {}).sort((a, b) => {
        if (a.id === game?.hostId) return -1;
        if (b.id === game?.hostId) return 1;
        return a.joinedAt - b.joinedAt;
      }),
    [game?.players, game?.hostId],
  );

  const zone = game?.zone ?? null;
  const zoneRegion = useMemo(() => (zone ? regionFor(zoneFramePoints(zone)) : null), [zone]);
  const mapRegion = useStickyRegion(zoneRegion);

  if (!game) {
    return (
      <Screen>
        <Title>Hunt not found</Title>
        <Muted style={styles.gap}>
          {session.gameCode
            ? 'That game closed. The host may have ended it.'
            : 'Join a hunt first.'}
        </Muted>
        <Button label="Back to start" variant="secondary" onPress={() => void leave()} />
      </Screen>
    );
  }

  const canStart = isHost && zoneIsValid(zone) && players.length >= 2;

  const handleZone = (next: Zone | null) => {
    setError(null);
    void setZone(game.code, next).catch((caught) => setError(errorMessage(caught)));
  };

  const handleStart = async () => {
    setStarting(true);
    setError(null);
    try {
      await startGame(game.code);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setStarting(false);
    }
  };

  const handleShare = () => {
    void Share.share({
      message: `Join my Runoff hunt. Code: ${game.code}`,
    }).catch(() => undefined);
  };

  const confirmLeave = () => {
    Alert.alert('Leave the hunt?', 'You can rejoin with the code while it is in the lobby.', [
      { text: 'Stay', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: () => void leave() },
    ]);
  };

  return (
    <Screen scroll>
      <View style={styles.topRow}>
        <Eyebrow>Lobby</Eyebrow>
        <Button
          label="Leave"
          variant="ghost"
          onPress={confirmLeave}
          style={styles.smallButton}
        />
      </View>

      <Card style={styles.codeCard}>
        <View style={styles.codeRow}>
          <View style={styles.codeBody}>
            <Eyebrow>Game code</Eyebrow>
            <Mono style={styles.code}>{game.code}</Mono>
          </View>
          <Button label="Share" variant="secondary" onPress={handleShare} style={styles.smallButton} />
        </View>
        <Muted>
          {players.length} of {game.settings.maxPlayers} players in. The zone holds
          up to ten.
        </Muted>
      </Card>

      {isHost ? (
        <Card title="Draw the zone">
          <ZoneEditor zone={zone} onChange={handleZone} />
        </Card>
      ) : (
        <Card title="The zone">
          {zone ? (
            <>
              <View style={styles.mapBox}>
                <GameMap initialRegion={mapRegion} zone={zone} />
              </View>
              <Muted>
                {zone.type === 'circle'
                  ? `Circle, ${Math.round(zone.radiusM)} m from the centre.`
                  : `Area with ${zone.points.length} corners.`}
              </Muted>
            </>
          ) : (
            <Muted>Waiting for the host to draw the zone…</Muted>
          )}
        </Card>
      )}

      {error ? <Banner tone="danger" title="Something broke" body={error} /> : null}

      <Card title={`Players · ${players.length}`}>
        {players.map((entry) => (
          <PlayerRow
            key={entry.id}
            player={entry}
            isYou={entry.id === session.playerId}
            isHost={entry.id === game.hostId}
            subtitle={entry.role ? entry.role.toUpperCase() : 'No role yet'}
          />
        ))}
      </Card>

      {isHost ? (
        <>
          <Button
            label="Start the hunt"
            variant="danger"
            onPress={() => void handleStart()}
            loading={starting}
            disabled={!canStart}
          />
          {!canStart ? (
            <Muted style={styles.hint}>
              {players.length < 2
                ? 'You need at least two players.'
                : 'Set a valid zone first: a circle, or an area with three corners.'}
            </Muted>
          ) : null}
        </>
      ) : (
        <Banner
          tone="amber"
          title="Waiting for the host"
          body={`${game.players[game.hostId]?.name ?? 'The host'} starts the hunt once everyone is in.`}
        />
      )}

      <Card title="House rules">
        <Body>
          <Body style={styles.rule}>
            • Staying near the other side for 15 seconds starts a quick-time event.
          </Body>
          <Body style={styles.rule}>
            • Win the quick-time event to catch, or to slip away.
          </Body>
          <Body style={styles.rule}>
            • Runners report to the Hunter every {formatMinutes(game.settings.broadcastMinutes)}.
          </Body>
          <Body style={styles.rule}>
            • {game.settings.proximityMinutes} minutes of close contact triggers a warning.
          </Body>
          <Body style={styles.rule}>
            • Leave the zone for {game.settings.boundaryGraceSec}s and you are out.
          </Body>
          <Body style={styles.rule}>
            • Survivors win if {formatMinutes(game.settings.durationMinutes)} passes.
          </Body>
        </Body>
      </Card>

      <Muted style={styles.footnote}>
        You are {player?.name ?? 'a player'}. Roles are drawn when the hunt starts.
      </Muted>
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
  smallButton: {
    minHeight: 40,
    paddingHorizontal: space(4),
  },
  codeCard: {
    gap: space(2),
  },
  codeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space(3),
  },
  codeBody: {
    gap: 2,
  },
  code: {
    fontSize: 34,
    letterSpacing: 6,
  },
  mapBox: {
    height: 240,
    borderRadius: radii.lg,
    overflow: 'hidden',
  },
  hint: {
    marginTop: -space(2),
    fontSize: 12,
  },
  rule: {
    fontSize: 14,
    color: colors.muted,
  },
  footnote: {
    fontSize: 12,
    textAlign: 'center',
  },
});
