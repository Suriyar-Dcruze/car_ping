/**
 * Premium dark theme, shared by sign-in and the app: deep graphite canvas (see Ambient), white text,
 * translucent glass cards with hairline borders, white pill actions with ink labels, and a champagne accent.
 */
export const colors = {
  primary: '#FFFFFF', // main actions are white pills
  primaryDeep: '#FFFFFF',
  primaryDisabled: 'rgba(255,255,255,0.3)',
  onPrimary: '#0D0E11',
  ink: '#0D0E11', // text/icons that sit on white surfaces
  accent: '#D4B483', // champagne
  link: '#FFFFFF',
  card: 'rgba(255,255,255,0.06)',
  cardBorder: 'rgba(255,255,255,0.1)',
  inactive: 'rgba(255,255,255,0.4)',
  dot: 'rgba(255,255,255,0.22)',
  text: '#FFFFFF',
  muted: 'rgba(255,255,255,0.58)',
  border: 'rgba(255,255,255,0.1)',
  bg: '#0D0E11',
  surface: 'rgba(255,255,255,0.04)',
  tile: 'rgba(255,255,255,0.07)', // stat tiles and icon wells
  dark: '#0D0E11',
  onDark: 'rgba(255,255,255,0.62)',
  error: '#F87171',
  errorBg: 'rgba(248,113,113,0.14)',
  success: '#4ADE80',
  successBg: 'rgba(74,222,128,0.12)',
};

/** Card surface tokens: translucent glass on the dark canvas; `solid` is a white card, `dark` an opaque raised panel. */
export const glass = {
  fill: 'rgba(255,255,255,0.06)',
  fillStrong: 'rgba(255,255,255,0.09)',
  fillTint: 'rgba(212,180,131,0.14)',
  fillDanger: 'rgba(248,113,113,0.13)',
  fillDark: '#17181C',
  fillSolid: '#FFFFFF',
  border: 'rgba(255,255,255,0.1)',
  borderSoft: 'rgba(255,255,255,0.06)',
  blur: 0,
};

/** Tinted tiles on the dark canvas: champagne, steel blue, plum. */
export const pastel = ['rgba(212,180,131,0.16)', 'rgba(74,93,133,0.32)', 'rgba(148,108,180,0.22)'] as const;

export const gradient = {
  bg: ['#0D0E11', '#0D0E11'] as const,
  primary: ['#FFFFFF', '#E9E9EC'] as const,
  accent: ['#E6CB98', '#B48D55'] as const, // champagne card
  danger: ['#F87171', '#DC2626'] as const,
};

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 };
export const radius = 24;
/** Fonts loaded in App.tsx: Unbounded for the Carping wordmark and display headlines; body text stays on the system font. */
export const fonts = {
  brand: 'Unbounded_700Bold', // same face as the welcome headline
  display: 'Unbounded_700Bold',
};

export const font = { title: 28, body: 16, small: 14 };

export const shadow = {
  shadowColor: '#000000',
  shadowOpacity: 0.3,
  shadowRadius: 24,
  shadowOffset: { width: 0, height: 10 },
  elevation: 3,
} as const;
