
/**
 * Paletas do aplicativo. Decisão do Jeferson: o tema PADRÃO é sempre o
 * claro (mesmo com o iPhone em modo escuro); o cliente pode selecionar o
 * black em Ajustes > Preferências > Tema, e a escolha fica salva no
 * aparelho (ver ThemeContext.tsx).
 */
export type ThemeName = 'light' | 'dark';

export interface Palette {
  primary: string; primaryDark: string; primarySoft: string; roseBg: string;
  background: string; card: string; text: string; muted: string; border: string;
  green: string; greenSoft: string; amber: string; amberSoft: string;
  graySoft: string; blue: string;
  input: string; sheet: string; menuBg: string; menuRing: string;
  heroFade: string; shadow: string; onPrimary: string;
  mapBg: string; mapStreet: string; mapPark: string; mapLabelBg: string; pinIdle: string;
  chartBar: string; warnBg: string; warnBorder: string; switchTrackOff: string;
  backdrop: string;
}

export const lightColors: Palette = {
  primary: '#E30613', primaryDark: '#B8000F', primarySoft: '#FFE9EA', roseBg: '#FFF5F5',
  background: '#FFF9F9', card: '#FFFFFF', text: '#17202A', muted: '#667085', border: '#F0D9DB',
  green: '#0B9D58', greenSoft: '#E4F6EC', amber: '#B77900', amberSoft: '#FFF3D6',
  graySoft: '#EEF1F4', blue: '#2563EB',
  input: '#FFFFFF', sheet: '#FFF7F7', menuBg: '#FFFFFF', menuRing: '#FFFFFF',
  heroFade: 'rgba(255,245,245,0.55)', shadow: '#B8000F', onPrimary: '#FFFFFF',
  mapBg: '#EAF2E8', mapStreet: '#FFFFFF', mapPark: '#CDE8C8',
  mapLabelBg: 'rgba(255,255,255,0.88)', pinIdle: '#8A94A6',
  chartBar: '#FFC9CD', warnBg: '#FFF8E6', warnBorder: '#F2D492', switchTrackOff: '#D7DCE3',
  backdrop: 'rgba(20,10,10,0.45)',
};

/** Black: preto/grafite avermelhado, cartões escuros, vermelho Lira de
 *  destaque e contraste alto no texto. */
export const darkColors: Palette = {
  primary: '#FF2B3A', primaryDark: '#D9041A', primarySoft: '#3A1116', roseBg: '#14090B',
  background: '#0D0708', card: '#1C1214', text: '#FFF4F4', muted: '#C4A8AC', border: '#3D2226',
  green: '#2ED573', greenSoft: '#0E2E1E', amber: '#FFC94D', amberSoft: '#33270A',
  graySoft: '#2A1D20', blue: '#6EA8FF',
  input: '#241619', sheet: '#1A0F12', menuBg: '#180D10', menuRing: '#2A161A',
  heroFade: 'rgba(20,9,11,0.55)', shadow: '#000000', onPrimary: '#FFFFFF',
  mapBg: '#14201A', mapStreet: '#2E3B33', mapPark: '#1C3324',
  mapLabelBg: 'rgba(20,12,14,0.88)', pinIdle: '#7A6A6E',
  chartBar: '#5C232B', warnBg: '#2E2408', warnBorder: '#6B5518', switchTrackOff: '#4A3438',
  backdrop: 'rgba(0,0,0,0.65)',
};

export const palettes: Record<ThemeName, Palette> = { light: lightColors, dark: darkColors };

/** Compatibilidade: código antigo que importava `colors` recebe o claro.
 *  Telas e componentes usam useTheme() para trocar de verdade. */
export const colors = lightColors;

export const radius = { card: 20, button: 16, chip: 999 };
export const spacing = { xs: 6, sm: 10, md: 16, lg: 22, xl: 30 };
/** Respiro no fim de toda lista: o menu inferior fica no fluxo (não absoluto),
 *  e este padding garante que o último item nunca fique colado/coberto. */
export const LIST_BOTTOM_PADDING = 36;
export const MIN_TOUCH = 48; // área mínima de toque (iOS HIG: 44pt; usamos 48)
