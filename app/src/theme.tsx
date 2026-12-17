import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { StyleSheet, useColorScheme } from 'react-native';
import { prefStorage } from './auth/tokenStorage';

/**
 * "Cobalt & Terracotta": two palettes with the same tokens. Light: cool mist canvas, white cards with hairline borders,
 * cobalt-navy actions with white labels, terracotta for the one thing to tap next. Dark: the same at night (deep navy
 * canvas, slate cards, pale-cobalt actions with navy labels). Plates, codes and counts use the mono face (fonts.mono).
 * Screens read the active palette through useTheme() / makeStyles(); the user picks System, Light or Dark in My Profile.
 */
const COBALT = '#1B2F5B';
const TERRACOTTA = '#E07A5F';
type G = readonly [string, string];

const dark = {
  colors: {
    primary: '#E4EBF8', // main actions are pale-cobalt pills
    primaryDeep: '#E4EBF8',
    primaryDisabled: 'rgba(228,235,248,0.3)',
    onPrimary: '#14254A',
    ink: '#14254A', // text/icons that sit on primary surfaces
    accentSolid: TERRACOTTA, // filled terracotta (arrow buttons, Scan, badges)
    onAccent: '#FFFFFF',
    accent: '#F0937A', // terracotta for text and icons
    accentSoft: 'rgba(240,147,122,0.14)',
    accentLine: 'rgba(240,147,122,0.4)',
    link: '#E4EBF8',
    card: '#121A2A',
    cardBorder: 'rgba(255,255,255,0.08)',
    inactive: 'rgba(228,235,248,0.42)',
    dot: 'rgba(228,235,248,0.22)',
    text: '#F1F4FA',
    muted: 'rgba(241,244,250,0.58)',
    border: 'rgba(255,255,255,0.09)',
    bg: '#0B1120',
    surface: 'rgba(255,255,255,0.04)',
    tile: 'rgba(160,180,220,0.09)', // stat tiles and icon wells
    fill: 'rgba(160,180,220,0.08)', // inputs, skeletons, soft buttons
    fillStrong: 'rgba(160,180,220,0.13)',
    sheet: '#111827', // opaque bottom sheets
    scrim: 'rgba(3,6,14,0.65)',
    dark: '#0B1120',
    onDark: 'rgba(241,244,250,0.62)',
    error: '#F87171',
    errorBg: 'rgba(248,113,113,0.14)',
    errorLine: 'rgba(248,113,113,0.4)',
    success: '#5BC79A',
    successBg: 'rgba(91,199,154,0.14)',
    // iOS system colours, for the iMessage-style chat and inbox
    bubbleMine: '#0A84FF',
    bubbleTheirs: '#222A3A',
    onBubbleTheirs: '#FFFFFF',
    label2: 'rgba(235,235,245,0.6)',
    label3: 'rgba(235,235,245,0.3)',
    separator: 'rgba(84,84,88,0.65)',
    systemFill: 'rgba(118,118,128,0.24)',
  },
  glass: {
    fill: '#121A2A',
    fillStrong: '#162036',
    fillTint: 'rgba(240,147,122,0.12)',
    fillDanger: 'rgba(248,113,113,0.13)',
    fillDark: '#141D2F', // opaque raised panel (tab bar, sheets)
    fillSolid: '#E4EBF8', // emphasis surface; put onPrimary content on it
    border: 'rgba(255,255,255,0.08)',
    borderSoft: 'rgba(255,255,255,0.05)',
    shadowOpacity: 0.35,
    blur: 0,
  },
  /** Tinted tiles: terracotta, cobalt, slate. */
  pastel: ['rgba(240,147,122,0.14)', 'rgba(91,127,214,0.2)', 'rgba(160,180,220,0.12)'] as readonly string[],
  gradient: {
    bg: ['#0B1120', '#0B1120'] as G,
    primary: ['#E4EBF8', '#C9D6F0'] as G,
    accent: ['#F0937A', '#D9654A'] as G,
    danger: ['#F87171', '#DC2626'] as G,
  },
};

type Palette = typeof dark;

const light: Palette = {
  colors: {
    primary: COBALT, // main actions are cobalt pills
    primaryDeep: COBALT,
    primaryDisabled: 'rgba(27,47,91,0.3)',
    onPrimary: '#FFFFFF',
    ink: '#FFFFFF',
    accentSolid: TERRACOTTA,
    onAccent: '#FFFFFF',
    accent: '#C85A3D', // deeper terracotta, readable as text on white
    accentSoft: 'rgba(224,122,95,0.14)',
    accentLine: 'rgba(224,122,95,0.4)',
    link: COBALT,
    card: '#FFFFFF',
    cardBorder: 'rgba(27,47,91,0.08)',
    inactive: 'rgba(20,27,45,0.4)',
    dot: 'rgba(27,47,91,0.18)',
    text: '#141B2D',
    muted: 'rgba(20,27,45,0.56)',
    border: 'rgba(27,47,91,0.1)',
    bg: '#EEF1F6',
    surface: 'rgba(27,47,91,0.03)',
    tile: '#EDF1F8',
    fill: 'rgba(27,47,91,0.06)',
    fillStrong: 'rgba(27,47,91,0.1)',
    sheet: '#FFFFFF',
    scrim: 'rgba(20,27,45,0.35)',
    dark: '#FFFFFF',
    onDark: 'rgba(20,27,45,0.6)',
    error: '#D64545',
    errorBg: 'rgba(214,69,69,0.1)',
    errorLine: 'rgba(214,69,69,0.35)',
    success: '#2E8F62',
    successBg: 'rgba(46,143,98,0.12)',
    bubbleMine: '#007AFF',
    bubbleTheirs: '#E9E9EB',
    onBubbleTheirs: '#000000',
    label2: 'rgba(60,60,67,0.6)',
    label3: 'rgba(60,60,67,0.3)',
    separator: 'rgba(60,60,67,0.29)',
    systemFill: 'rgba(118,118,128,0.12)',
  },
  glass: {
    fill: '#FFFFFF',
    fillStrong: '#FFFFFF',
    fillTint: 'rgba(224,122,95,0.1)',
    fillDanger: 'rgba(214,69,69,0.07)',
    fillDark: '#FFFFFF',
    fillSolid: COBALT,
    border: 'rgba(27,47,91,0.08)',
    borderSoft: 'rgba(27,47,91,0.05)',
    shadowOpacity: 0.08,
    blur: 0,
  },
  pastel: ['rgba(224,122,95,0.12)', 'rgba(27,47,91,0.08)', 'rgba(27,47,91,0.05)'],
  gradient: {
    bg: ['#EEF1F6', '#EEF1F6'] as G,
    primary: [COBALT, '#243C70'] as G,
    accent: ['#E8907A', '#D9654A'] as G,
    danger: ['#F87171', '#DC2626'] as G,
  },
};

export type Scheme = 'light' | 'dark';
export type ThemeMode = 'system' | Scheme;
export type Theme = Palette & { scheme: Scheme };

const THEMES: Record<Scheme, Theme> = { dark: { ...dark, scheme: 'dark' }, light: { ...light, scheme: 'light' } };

/**
 * The dark palette, fixed. Only for screens that stay dark whatever the setting (sign-in, the call screen, the camera);
 * everything else uses useTheme() / makeStyles().
 */
export const { colors, glass, pastel, gradient } = dark;

type Ctx = { theme: Theme; mode: ThemeMode; setMode: (m: ThemeMode) => void };
const ThemeContext = createContext<Ctx>({ theme: THEMES.dark, mode: 'system', setMode: () => {} });
const MODE_KEY = 'carping.theme';

/** Follows the phone's appearance unless the user chose Light or Dark; the choice is remembered on the device. */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode | null>(null);
  useEffect(() => {
    void prefStorage.get(MODE_KEY).then((v) => setModeState(v === 'light' || v === 'dark' ? v : 'system'));
  }, []);
  const setMode = useCallback((m: ThemeMode) => {
    setModeState(m);
    void prefStorage.set(MODE_KEY, m);
  }, []);
  const m = mode ?? 'system';
  const scheme: Scheme = m !== 'system' ? m : system === 'light' ? 'light' : 'dark';
  const value = useMemo(() => ({ theme: THEMES[scheme], mode: m, setMode }), [scheme, m, setMode]);
  if (!mode) return null; // a few ms while the saved choice loads, so the wrong theme never flashes
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/** Pins a subtree to one palette (sign-in, calls and the camera are always dark). */
export function ForceScheme({ scheme, children }: { scheme: Scheme; children: React.ReactNode }) {
  const parent = useContext(ThemeContext);
  const value = useMemo(() => ({ ...parent, theme: THEMES[scheme] }), [parent, scheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext).theme;

/** The appearance setting: what the user picked (system/light/dark), and the palette actually showing. */
export function useThemeMode() {
  const { theme, mode, setMode } = useContext(ThemeContext);
  return { mode, setMode, scheme: theme.scheme };
}

/** Theme-aware StyleSheet: `const useS = makeStyles((t) => ({ ... }))`, then `const s = useS()` in the component. */
type NamedStyles = Parameters<typeof StyleSheet.create>[0];
export function makeStyles<T extends NamedStyles>(fn: (t: Theme) => T & NamedStyles) {
  const cache: Partial<Record<Scheme, Readonly<T>>> = {};
  return function useStyles(): Readonly<T> {
    const t = useTheme();
    return (cache[t.scheme] ??= StyleSheet.create(withFonts(fn(t))));
  };
}

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 };
export const radius = 24;
/**
 * Type: Plus Jakarta Sans (400/500/600/700) for headings, body, buttons and labels; IBM Plex Mono (400/500/600) for
 * plates, counters and technical metadata. Loaded in App.tsx. Custom fonts ship one file per weight, so styles keep
 * writing `fontWeight` and withFonts() swaps in the matching file.
 */
export const fonts = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  brand: 'PlusJakartaSans_700Bold', // wordmark
  display: 'PlusJakartaSans_700Bold', // big titles
  monoRegular: 'IBMPlexMono_400Regular',
  mono: 'IBMPlexMono_500Medium', // number plates, eTag codes, counts
  monoBold: 'IBMPlexMono_600SemiBold',
};
const SANS = [fonts.regular, fonts.medium, fonts.semibold, fonts.bold];
const MONO = [fonts.monoRegular, fonts.mono, fonts.monoBold];
const weightOf = (w: unknown) => (w === 'bold' ? 700 : Number(w) || 400);

/** Gives every text style the right Jakarta / Plex Mono file for its weight (fontWeight is then dropped). */
export function withFonts<T extends Record<string, any>>(styles: T): T {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(styles)) {
    if (!v || typeof v !== 'object' || !('fontSize' in v || 'fontWeight' in v || 'fontFamily' in v)) { out[k] = v; continue; }
    const fam: string | undefined = v.fontFamily;
    const w = weightOf(v.fontWeight ?? (fam === fonts.monoBold ? 600 : fam === fonts.mono ? 500 : fam === fonts.display || fam === fonts.brand ? 700 : undefined));
    const mono = !!fam && MONO.includes(fam);
    if (fam && !mono && !SANS.includes(fam)) { out[k] = v; continue; } // some other face on purpose
    const { fontWeight: _w, ...rest } = v as Record<string, any>;
    // Jakarta is set a little tighter than the old faces, so negative tracking tuned for them is halved.
    if (!mono && typeof rest.letterSpacing === 'number' && rest.letterSpacing < 0) rest.letterSpacing /= 2;
    out[k] = { ...rest, fontFamily: mono ? MONO[w >= 600 ? 2 : w >= 500 ? 1 : 0] : SANS[w >= 700 ? 3 : w >= 600 ? 2 : w >= 500 ? 1 : 0] };
  }
  return out as T;
}
/** StyleSheet.create with the app fonts applied. */
export const createStyles = <T extends NamedStyles>(styles: T & NamedStyles): T => StyleSheet.create(withFonts(styles)) as T;

export const font = { title: 28, body: 16, small: 14 };

export const shadow = {
  shadowColor: '#000000',
  shadowOpacity: 0.3,
  shadowRadius: 24,
  shadowOffset: { width: 0, height: 10 },
  elevation: 3,
} as const;
