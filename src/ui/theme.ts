import { Color } from 'expo-router';
import { createContext, createElement, type ReactNode, use, useMemo } from 'react';
import { type ColorValue, Platform, useColorScheme } from 'react-native';

export interface Theme {
  dark: boolean;
  background: ColorValue;
  card: ColorValue;
  /** Fills behind controls and inside cards. */
  fill: ColorValue;
  text: ColorValue;
  textMuted: ColorValue;
  accent: ColorValue;
  onAccent: ColorValue;
  accentSoft: ColorValue;
  onAccentSoft: ColorValue;
  border: ColorValue;
  danger: ColorValue;
  /** Plain hex values, since SVG can't take system colors on every platform. */
  chart: { grid: string; label: string; track: string; crosshair: string; surface: string };
}

const chart = {
  light: { grid: '#E3E4E8', label: '#5F6470', track: '#E8E9ED', crosshair: '#8A8F9B', surface: '#FFFFFF' },
  dark: { grid: '#2C2F36', label: '#A0A5B1', track: '#2E3138', crosshair: '#8A8F9B', surface: '#1B1D22' },
};

function build(dark: boolean): Theme {
  const shared = { dark, chart: dark ? chart.dark : chart.light };
  if (Platform.OS === 'ios') {
    const c = Color.ios;
    return {
      ...shared,
      background: c.systemGroupedBackground, card: c.secondarySystemGroupedBackground, fill: c.tertiarySystemFill,
      text: c.label, textMuted: c.secondaryLabel, accent: c.systemOrange, onAccent: '#FFFFFF',
      accentSoft: c.tertiarySystemFill, onAccentSoft: c.label, border: c.separator, danger: c.systemRed,
    };
  }
  if (Platform.OS === 'android') {
    // Material You colors, taken from the person's wallpaper on Android 12 and later.
    const c = Color.android.dynamic;
    return {
      ...shared,
      background: c.surface, card: c.surfaceContainer, fill: c.surfaceContainerHighest,
      text: c.onSurface, textMuted: c.onSurfaceVariant, accent: c.primary, onAccent: c.onPrimary,
      accentSoft: c.secondaryContainer, onAccentSoft: c.onSecondaryContainer, border: c.outlineVariant, danger: c.error,
    };
  }
  return dark
    ? { ...shared, background: '#111217', card: '#1B1D22', fill: '#282B32', text: '#ECEDF1', textMuted: '#A0A5B1', accent: '#FF9A4D', onAccent: '#1B1005', accentSoft: '#3A2A1E', onAccentSoft: '#FFC59B', border: '#2E3138', danger: '#FF7383' }
    : { ...shared, background: '#F3F4F7', card: '#FFFFFF', fill: '#E9EAEF', text: '#1B1D22', textMuted: '#5F6470', accent: '#B84A06', onAccent: '#FFFFFF', accentSoft: '#FCE6D6', onAccentSoft: '#7A3204', border: '#DFE1E7', danger: '#C4162A' };
}

const ThemeContext = createContext<Theme | null>(null);

/** Reads the system colors once per color scheme, because Android looks each of them up natively. */
export function AppThemeProvider({ children }: { children: ReactNode }) {
  const dark = useColorScheme() === 'dark';
  const theme = useMemo(() => build(dark), [dark]);
  return createElement(ThemeContext, { value: theme }, children);
}

export function useTheme(): Theme {
  const theme = use(ThemeContext);
  if (!theme) throw new Error('useTheme needs AppThemeProvider');
  return theme;
}

export const isWeb = Platform.OS === 'web';
export const radius = { card: Platform.select({ ios: 22, android: 16, default: 12 }), control: Platform.select({ ios: 18, android: 8, default: 8 }) };
