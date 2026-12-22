import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radii, space } from '../theme';
import type { Player } from '../types';

export function PlayerRow({
  player,
  isYou,
  isHost,
  subtitle,
}: {
  player: Player;
  isYou: boolean;
  isHost: boolean;
  subtitle?: string;
}) {
  const dotColor =
    player.status === 'eliminated'
      ? colors.faint
      : player.role === 'hunter'
        ? colors.hunter
        : colors.runner;

  return (
    <View style={styles.row}>
      <View style={[styles.dot, { backgroundColor: dotColor }]} />
      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={1}>
          {player.name}
          {isYou ? ' (you)' : ''}
        </Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {isHost ? (
        <View style={styles.tag}>
          <Text style={styles.tagLabel}>Host</Text>
        </View>
      ) : null}
      {player.status === 'eliminated' ? (
        <View style={[styles.tag, styles.tagDim]}>
          <Text style={[styles.tagLabel, { color: colors.faint }]}>Out</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    paddingVertical: space(2.5),
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  body: {
    flex: 1,
    gap: 1,
  },
  name: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.faint,
  },
  tag: {
    paddingHorizontal: space(2),
    paddingVertical: 2,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceRaised,
  },
  tagDim: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: colors.border,
  },
  tagLabel: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1,
    color: colors.muted,
    textTransform: 'uppercase',
  },
});
