export const colors = {
  primary: '#38BDF8', // Carping sky blue
  primaryDeep: '#0EA5E9',
  primaryDisabled: '#BAE6FD',
  onPrimary: '#0F172A',
  link: '#0369A1',
  card: '#FFFFFF',
  cardBorder: 'rgba(255,255,255,0.75)',
  inactive: '#7C8CA0',
  dot: 'rgba(15,23,42,0.18)',
  text: '#0B1B2B',
  muted: '#5B6B7C',
  border: 'rgba(15,23,42,0.12)',
  bg: '#EAF6FF',
  surface: '#F1F5F9',
  error: '#DC2626',
  errorBg: '#FEF2F2',
  success: '#15803D',
  successBg: '#F0FDF4',
};

/** Frosted-glass tokens: a translucent white fill over a blur, a bright hairline and a soft coloured shadow. */
export const glass = {
  fill: 'rgba(255,255,255,0.34)',
  fillStrong: 'rgba(255,255,255,0.55)',
  fillTint: 'rgba(186,230,253,0.42)',
  fillDanger: 'rgba(254,202,202,0.5)',
  border: 'rgba(255,255,255,0.85)',
  borderSoft: 'rgba(255,255,255,0.55)',
  blur: 40,
};

export const gradient = {
  bg: ['#EFF8FF', '#CFEAFF', '#B9DEFF'] as const,
  primary: ['#67D0FF', '#2BAEF2'] as const,
  danger: ['#F87171', '#DC2626'] as const,
};

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 };
export const radius = 16;
export const font = { title: 28, body: 16, small: 14 };

export const shadow = {
  shadowColor: '#0B5C8F',
  shadowOpacity: 0.12,
  shadowRadius: 18,
  shadowOffset: { width: 0, height: 8 },
  elevation: 3,
} as const;
