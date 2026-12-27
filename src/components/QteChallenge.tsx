import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, space } from '../theme';

export type QTEResult = 'win' | 'lose';

type Props = {
  /** How long the heart takes to close, in ms. */
  durationMs?: number;
  /** Scale range where a tap counts as a win. */
  sweetSpot?: { min: number; max: number };
  /** Called once with the result. */
  onResult: (result: QTEResult) => void;
};

/**
 * A heart that closes in over a few seconds. Tap while it sits in the sweet
 * spot to win. Tap too early, too late, or not at all, and you lose.
 */
export function QteChallenge({
  durationMs = 3000,
  sweetSpot = { min: 0.55, max: 0.85 },
  onResult,
}: Props) {
  const [scale] = useState(() => new Animated.Value(1.9));
  const [done, setDone] = useState(false);
  const [outcome, setOutcome] = useState<QTEResult | null>(null);
  const resultRef = useRef<QTEResult | null>(null);

  useEffect(() => {
    const animation = Animated.timing(scale, {
      toValue: 0.35,
      duration: durationMs,
      easing: Easing.in(Easing.quad),
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (!finished) return;
      if (resultRef.current === null) {
        resultRef.current = 'lose';
        setOutcome('lose');
        setDone(true);
        onResult('lose');
      }
    });
    return () => animation.stop();
  }, [durationMs, onResult, scale]);

  const handleTap = () => {
    if (resultRef.current !== null) return;
    const current = (scale as unknown as { _value: number })._value;
    const win = current >= sweetSpot.min && current <= sweetSpot.max;
    const res: QTEResult = win ? 'win' : 'lose';
    resultRef.current = res;
    setOutcome(res);
    setDone(true);
    onResult(res);
  };

  return (
    <Pressable onPress={handleTap} style={styles.root}>
      <View style={styles.center}>
        <Animated.View style={[styles.ring, { transform: [{ scale }] }]} />
        <View style={styles.heart}>
          <Text style={styles.heartGlyph}>♥</Text>
        </View>
      </View>
      <Text style={styles.hint}>
        {done ? (outcome === 'win' ? 'Hit!' : 'Missed.') : 'Tap when the ring closes on the heart.'}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.92)',
  },
  center: {
    width: 220,
    height: 220,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    borderWidth: 6,
    borderColor: colors.accent,
  },
  heart: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.borderStrong,
  },
  heartGlyph: {
    fontSize: 34,
    color: colors.accentText,
  },
  hint: {
    marginTop: space(6),
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'center',
  },
});
