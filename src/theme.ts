/**
 * Runoff palette: black is the primary colour, #AC0707 the secondary accent.
 * Everything else is a neutral shade of black or white so the red stays loud.
 */
export const colors = {
  // Primary
  black: '#000000',
  primary: '#000000',

  // Secondary
  secondary: '#AC0707',
  accent: '#AC0707',
  accentText: '#E26868',
  accentDim: 'rgba(172, 7, 7, 0.14)',
  accentDimStrong: 'rgba(172, 7, 7, 0.24)',

  bg: '#000000',
  surface: '#0A0A0A',
  surfaceAlt: '#121212',
  surfaceRaised: '#1A1A1A',
  border: '#242424',
  borderStrong: '#343434',
  text: '#F5F5F5',
  muted: '#9A9A9A',
  faint: '#6F6F6F',
  white: '#FFFFFF',

  // Roles and states, kept as names used across screens.
  hunter: '#AC0707',
  hunterDim: 'rgba(172, 7, 7, 0.14)',
  runner: '#E8E8E8',
  runnerDim: 'rgba(232, 232, 232, 0.08)',
  danger: '#AC0707',
  dangerDim: 'rgba(172, 7, 7, 0.20)',
  amber: '#E26868',
  amberDim: 'rgba(172, 7, 7, 0.09)',
  zone: '#AC0707',
} as const;

export const radii = {
  sm: 10,
  md: 16,
  lg: 22,
  xl: 28,
  pill: 999,
} as const;

export const space = (n: number) => n * 4;

export const text = {
  display: {
    fontSize: 40,
    fontWeight: '800' as const,
    letterSpacing: -1.6,
    color: colors.text,
  },
  title: {
    fontSize: 24,
    fontWeight: '700' as const,
    letterSpacing: -0.6,
    color: colors.text,
  },
  subtitle: {
    fontSize: 17,
    fontWeight: '600' as const,
    letterSpacing: -0.2,
    color: colors.text,
  },
  body: {
    fontSize: 15,
    fontWeight: '400' as const,
    color: colors.text,
    lineHeight: 21,
  },
  muted: {
    fontSize: 14,
    fontWeight: '400' as const,
    color: colors.muted,
    lineHeight: 20,
  },
  label: {
    fontSize: 11,
    fontWeight: '700' as const,
    letterSpacing: 1.6,
    color: colors.faint,
  },
  mono: {
    fontSize: 15,
    fontWeight: '600' as const,
    letterSpacing: 1,
    color: colors.text,
  },
} as const;
