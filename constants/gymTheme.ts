/**
 * Visual system for the gym app (HCI-focused: contrast, hierarchy, calm surfaces).
 */
export const GymTheme = {
  canvas: '#e8eeea',
  surface: '#ffffff',
  surfaceMuted: '#f4f7f5',
  border: '#d5ded8',
  borderStrong: '#b8c9bf',
  text: '#0a120e',
  textSecondary: '#3d5248',
  muted: '#5c6b62',
  subtle: '#8a968e',
  primary: '#0a6b52',
  primaryBright: '#0d8f6e',
  primarySoft: '#d4ede5',
  warningBg: '#fff4e0',
  warningBorder: '#e8c98a',
  warningText: '#6b5420',
  danger: '#b4232c',
  dangerSoft: '#fde8e8',
  radiusLg: 20,
  radiusMd: 14,
  radiusSm: 10,
  shadow: {
    card: {
      shadowColor: '#0a120e',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.06,
      shadowRadius: 12,
      elevation: 3,
    },
  },
} as const;
