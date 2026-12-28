import { router } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  Body,
  Button,
  Card,
  Eyebrow,
  Muted,
  Pill,
  Screen,
} from '../components/ui';
import { useRouteGuard } from '../hooks/useRouteGuard';
import { useGame } from '../state/GameProvider';
import { colors, space } from '../theme';

export default function RevealScreen() {
  useRouteGuard('/reveal');

  const { game, player, acknowledgeReveal } = useGame();

  if (!game || !player || !player.role) {
    return (
      <Screen>
        <Muted>Drawing roles…</Muted>
      </Screen>
    );
  }

  const isHunter = player.role === 'hunter';
  const accent = isHunter ? colors.accentText : colors.text;

  return (
    <Screen>
      <View style={styles.body}>
        <Eyebrow>Role revealed</Eyebrow>
        <Text style={[styles.role, { color: accent }]}>
          {isHunter ? 'HUNTER' : 'RUNNER'}
        </Text>
        <Pill
          label={isHunter ? 'You are hunting' : 'You are running'}
          tone={isHunter ? 'hunter' : 'runner'}
        />
      </View>

      <Card title={isHunter ? 'Your job' : 'Your job'}>
        {isHunter ? (
          <Body>
            <Body style={styles.line}>
              • Stay within Bluetooth range of a Runner for 15 seconds to start
              a quick-time event. Win it and they are out.
            </Body>
            <Body style={styles.line}>
              • Runners check in every{' '}
              {game.settings.broadcastMinutes} minutes. That is your only map of
              them.
            </Body>
            <Body style={styles.line}>
              • Stay close. Five minutes of contact is survivable for them, but
              puts them on edge.
            </Body>
            <Body style={styles.line}>
              • Catch every Runner, or the survivors win when time runs out.
            </Body>
          </Body>
        ) : (
          <Body>
            <Body style={styles.line}>
              • Stay inside the zone. Cross the boundary and you get a warning —
              then you are out.
            </Body>
            <Body style={styles.line}>
              • Your position reaches the Hunter every{' '}
              {game.settings.broadcastMinutes} minutes.
            </Body>
            <Body style={styles.line}>
              • Keep away from them. Close contact for{' '}
              {game.settings.proximityMinutes} minutes plays a warning on your
              phone.
            </Body>
            <Body style={styles.line}>
              • If a Hunter stays close for 15 seconds, a quick-time event
              starts. Win it to slip away. Lose it and you are out.
            </Body>
          </Body>
        )}
      </Card>

      <Muted style={styles.note}>
        Keep the app open. Positions update in the background, but the phone has to
        stay awake.
      </Muted>

      <Button
        label="Enter the map"
        variant={isHunter ? 'danger' : 'runner'}
        onPress={() => {
          acknowledgeReveal();
          router.replace('/game');
        }}
        style={styles.cta}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: {
    flex: 1,
    justifyContent: 'center',
    gap: space(3),
    paddingVertical: space(8),
  },
  role: {
    fontSize: 54,
    fontWeight: '900',
    letterSpacing: -2,
  },
  line: {
    fontSize: 14,
    color: colors.muted,
    lineHeight: 21,
  },
  note: {
    fontSize: 12,
    marginTop: space(3),
  },
  cta: {
    marginTop: space(4),
  },
});
