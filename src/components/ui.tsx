import React, { type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { colors, radii, space, text as typography } from '../theme';

/* ------------------------------------------------------------------ text */

type TextBlockProps = { children: ReactNode; style?: StyleProp<TextStyle> };

export function Display({ children, style }: TextBlockProps) {
  return <Text style={[typography.display, style]}>{children}</Text>;
}

export function Title({ children, style }: TextBlockProps) {
  return <Text style={[typography.title, style]}>{children}</Text>;
}

export function Subtitle({ children, style }: TextBlockProps) {
  return <Text style={[typography.subtitle, style]}>{children}</Text>;
}

export function Body({ children, style }: TextBlockProps) {
  return <Text style={[typography.body, style]}>{children}</Text>;
}

export function Muted({ children, style }: TextBlockProps) {
  return <Text style={[typography.muted, style]}>{children}</Text>;
}

export function Eyebrow({ children, style }: TextBlockProps) {
  return <Text style={[typography.label, style]}>{children}</Text>;
}

export function Mono({ children, style }: TextBlockProps) {
  return <Text style={[typography.mono, style]}>{children}</Text>;
}

/* ---------------------------------------------------------------- screen */

export function Screen({
  children,
  scroll = false,
  edges = ['top', 'bottom'],
  contentStyle,
}: {
  children: ReactNode;
  scroll?: boolean;
  edges?: Edge[];
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const inner = (
    <View style={[styles.screenContent, contentStyle]}>{children}</View>
  );
  return (
    <SafeAreaView style={styles.screen} edges={edges}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {inner}
        </ScrollView>
      ) : (
        inner
      )}
    </SafeAreaView>
  );
}

/* ---------------------------------------------------------------- button */

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'runner';

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      onPress={onPress}
      disabled={inactive}
      style={({ pressed }) => [
        styles.button,
        variantStyles[variant],
        inactive && styles.buttonDisabled,
        pressed && !inactive && styles.buttonPressed,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={colors.text} />
      ) : (
        <Text style={[styles.buttonLabel, labelStyles[variant]]}>{label}</Text>
      )}
    </Pressable>
  );
}

const variantStyles: Record<ButtonVariant, ViewStyle> = {
  // Black is primary: a black slab with a red edge carries the main action.
  primary: {
    backgroundColor: colors.primary,
    borderColor: 'rgba(172, 7, 7, 0.65)',
  },
  secondary: { backgroundColor: colors.surfaceAlt, borderColor: colors.borderStrong },
  ghost: { backgroundColor: 'transparent', borderColor: colors.border },
  danger: { backgroundColor: colors.secondary, borderColor: colors.secondary },
  runner: {
    backgroundColor: 'transparent',
    borderColor: 'rgba(245, 245, 245, 0.45)',
  },
};

const labelStyles: Record<ButtonVariant, TextStyle> = {
  primary: { color: colors.text },
  secondary: { color: colors.text },
  ghost: { color: colors.muted },
  danger: { color: colors.white },
  runner: { color: colors.text },
};

/* ------------------------------------------------------------------ card */

export function Card({
  children,
  style,
  title,
  accessory,
}: {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  title?: string;
  accessory?: ReactNode;
}) {
  return (
    <View style={[styles.card, style]}>
      {title || accessory ? (
        <View style={styles.cardHeader}>
          {title ? <Eyebrow>{title}</Eyebrow> : <View />}
          {accessory}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/* ------------------------------------------------------------------ pill */

export type PillTone = 'neutral' | 'hunter' | 'runner' | 'amber' | 'danger';

export function Pill({ label, tone = 'neutral' }: { label: string; tone?: PillTone }) {
  return (
    <View style={[styles.pill, pillStyles[tone].container]}>
      <Text style={[styles.pillLabel, pillStyles[tone].label]}>{label}</Text>
    </View>
  );
}

const pillStyles: Record<PillTone, { container: ViewStyle; label: TextStyle }> = {
  neutral: { container: { backgroundColor: colors.surfaceRaised }, label: { color: colors.muted } },
  hunter: {
    container: { backgroundColor: colors.accentDim },
    label: { color: colors.accentText },
  },
  runner: {
    container: { backgroundColor: colors.runnerDim },
    label: { color: colors.text },
  },
  amber: {
    container: { backgroundColor: colors.amberDim },
    label: { color: colors.amber },
  },
  danger: {
    container: { backgroundColor: colors.accentDimStrong },
    label: { color: colors.accentText },
  },
};

/* ---------------------------------------------------------------- banner */

export function Banner({
  tone,
  title,
  body,
}: {
  tone: 'danger' | 'amber' | 'runner';
  title: string;
  body?: string;
}) {
  const palette = {
    danger: {
      bg: colors.accentDimStrong,
      border: colors.secondary,
      text: '#F0A0A0',
    },
    amber: {
      bg: colors.amberDim,
      border: 'rgba(172, 7, 7, 0.55)',
      text: colors.accentText,
    },
    runner: {
      bg: colors.runnerDim,
      border: '#3A3A3A',
      text: colors.text,
    },
  }[tone];
  return (
    <View style={[styles.banner, { backgroundColor: palette.bg, borderColor: palette.border }]}>
      <Text style={[styles.bannerTitle, { color: palette.text }]}>{title}</Text>
      {body ? <Text style={[styles.bannerBody, { color: palette.text }]}>{body}</Text> : null}
    </View>
  );
}

/* --------------------------------------------------------------- divider */

export function Divider({ label }: { label?: string }) {
  return (
    <View style={styles.dividerRow}>
      <View style={styles.dividerLine} />
      {label ? <Text style={styles.dividerLabel}>{label}</Text> : null}
      <View style={styles.dividerLine} />
    </View>
  );
}

/* ------------------------------------------------------------------ stat */

export function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, tone ? { color: tone } : null]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

/* ----------------------------------------------------------------- field */

export function Field({
  label,
  style,
  ...inputProps
}: TextInputProps & { label?: string }) {
  return (
    <View style={styles.field}>
      {label ? <Eyebrow>{label}</Eyebrow> : null}
      <TextInput
        placeholderTextColor={colors.faint}
        selectionColor={colors.runner}
        {...inputProps}
        style={[styles.input, style]}
      />
    </View>
  );
}

/* ---------------------------------------------------------------- styles */

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  screenContent: {
    flexGrow: 1,
    paddingHorizontal: space(5),
    paddingTop: space(4),
    paddingBottom: space(6),
  },
  scrollContent: {
    flexGrow: 1,
  },
  button: {
    minHeight: 54,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space(5),
  },
  buttonDisabled: {
    opacity: 0.4,
  },
  buttonPressed: {
    opacity: 0.82,
  },
  buttonLabel: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space(4),
    gap: space(3),
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space(2),
  },
  pill: {
    alignSelf: 'flex-start',
    borderRadius: radii.pill,
    paddingHorizontal: space(2.5),
    paddingVertical: space(1),
  },
  pillLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  banner: {
    borderRadius: radii.md,
    borderWidth: 1,
    padding: space(3),
    gap: space(1),
  },
  bannerTitle: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  bannerBody: {
    fontSize: 13,
    fontWeight: '500',
    opacity: 0.9,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    paddingVertical: space(2),
  },
  dividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  dividerLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.6,
    color: colors.faint,
    textTransform: 'uppercase',
  },
  stat: {
    flex: 1,
    gap: 2,
  },
  statValue: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.6,
    color: colors.text,
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.4,
    color: colors.faint,
    textTransform: 'uppercase',
  },
  field: {
    gap: space(1.5),
  },
  input: {
    minHeight: 52,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
    paddingHorizontal: space(4),
    color: colors.text,
    fontSize: 17,
    fontWeight: '600',
  },
});
