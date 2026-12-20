export const COLORS = {
  black: '#0A0A0A',
  darkCard: '#141414',
  darkBorder: 'rgba(255, 255, 255, 0.08)',
  primary: '#E30613',
  primaryDark: '#B8000F',
  primaryBright: '#FF2B3A',
  primaryLight: '#FFE9EA',
  primaryTint: '#FFF5F5',
  primaryBorder: '#F0D9DB',
  onPrimary: '#FFFFFF',
  background: '#F4F5F7',
  card: '#FFFFFF',
  textPrimary: '#0A0A0A',
  textSecondary: '#6B7280',
  textMuted: '#9CA3AF',
  textWhite: '#FFFFFF',
  border: '#E5E7EB',
  green: '#10B981',
  greenLight: '#DCFCE7',
  greenText: '#15803D',
  orange: '#F59E0B',
  orangeLight: '#FEF3C7',
  orangeText: '#B45309',
  red: '#EF4444',
  redLight: '#FEE2E2',
  redText: '#B91C1C',
  gray: '#9CA3AF',
  grayLight: '#F3F4F6',
};

export const FONTS = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semiBold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extraBold: 'PlusJakartaSans_800ExtraBold',
};

export const SIZES = {
  cardRadius: 20,
  tabBarHeight: 72,
  tabBarRadius: 26,
  screenPaddingBottom: 24,
};

// Limite de escala de fonte para respeitar acessibilidade (Dynamic Type)
// sem quebrar títulos, chips, botões e barra inferior em fontes ampliadas.
export const FONT_SCALE = {
  normal: 1.2,
  compact: 1.1,
} as const;
