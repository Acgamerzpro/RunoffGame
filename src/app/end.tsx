import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PlayerRow } from '../components/PlayerRow';
import {
  Body,
  Button,
  Card,
  Eyebrow,
  Muted,
  Screen,
  Stat,
} from '../components/ui';
import { useLeaveGame } from '../hooks/useLeaveGame';
import { useRouteGuard } from '../hooks/useRouteGuard';
import { formatClock, formatMinutes } from '../lib/format';
import { useGame } from '../state/GameProvider';
import { useSession } from '../state/SessionProvider';
import { colors, space } from '../theme';

export default function EndScreen() {
  useRouteGuard('/end');

  const { game, player } = useGame();
  const { session } = useSession();
  const leave = useLeaveGame();

  if (!game) {
    return (
      <Screen>
        <Muted>This hunt is gone.</Muted>
        <Button label="Back to start" variant="secondary" onPress={() => void leave()} />
      </Screen>
    );
  }

  const players = Object.values(game.players ?? {}).sort((a, b) => {
    if (a.id === game.hostId) return -1;
    if (b.id === game.hostId) return 1;
    return a.joinedAt - b.joinedAt;
  });
  const runners = players.filter((entry) => entry.role === 'runner');
  const caught = runners.filter((entry) => entry.status === 'eliminated').length;
  const duration =
    (game.endedAt ?? Date.now()) - (game.startedAt ?? game.createdAt);
  const huntersWon = game.winner === 'hunter';
  const youWon =
    player?.role === 'hunter' ? huntersWon : player?.role === 'runner' ? !huntersWon : false;

  return (
    <Screen scroll>
      <View style={styles.hero}>
        <Eyebrow>Hunt over</Eyebrow>
        <Text
          style={[
            styles.headline,
            { color: huntersWon ? colors.accentText : colors.text },
          ]}
        >
          {huntersWon ? 'THE HUNTER CLEARED THE ZONE' : 'THE RUNNERS SURVIVED'}
        </Text>
        <Body style={styles.verdict}>
          {player?.role
            ? youWon
              ? 'Your side took it.'
              : 'Your side lost. Next hunt is yours.'
            : 'You watched this one from the sidelines.'}
        </Body>
      </View>

      <Card>
        <View style={styles.statsRow}>
          <Stat label="Caught" value={`${caught}/${runners.length}`} />
          <Stat label="Length" value={formatClock(duration)} />
          <Stat
            label="Pings used"
            value={`${game.pings?.used ?? 0}/${game.settings.pingCount}`}
          />
        </View>
      </Card>

      <Card title="Final standings">
        {players.map((entry) => (
          <PlayerRow
            key={entry.id}
            player={entry}
            isYou={entry.id === session.playerId}
            isHost={entry.id === game.hostId}
            subtitle={
              entry.role === 'hunter'
                ? entry.switchedToHunter
                  ? 'hunter (late join)'
                  : 'hunter'
                : entry.status === 'eliminated'
                  ? entry.eliminationReason === 'boundary'
                    ? 'left the zone'
                    : 'caught by a ping'
                  : 'survived'
            }
          />
        ))}
      </Card>

      <Card title="Zone">
        <Muted>
          {game.zone
            ? game.zone.type === 'circle'
              ? `Circle, ${Math.round(game.zone.radiusM)} m from the centre.`
              : `Area with ${game.zone.points.length} corners.`
            : 'No zone was ever set.'}
          {'  '}Round limit {formatMinutes(game.settings.durationMinutes)}.
        </Muted>
      </Card>

      <Button label="Back to start" onPress={() => void leave()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: {
    gap: space(2),
    paddingVertical: space(6),
  },
  headline: {
    fontSize: 34,
    fontWeight: '900',
    letterSpacing: -1.2,
    lineHeight: 38,
  },
  verdict: {
    color: colors.muted,
  },
  statsRow: {
    flexDirection: 'row',
    gap: space(3),
  },
});
