import { Platform, StyleSheet } from 'react-native';
import { Easing } from 'react-native-reanimated';

/** The same violet-on-night palette as the web app's css/variables.css. */
export const colors = {
  base: '#0c0912',
  sunken: '#0d0915b8',
  panel: '#17121f',
  glass: '#191122d9',
  glassEdge: '#e4ceff1f',
  soft: '#b99ae814',
  softStrong: '#b99ae829',
  border: '#b99ae83d',
  primary: '#c7a2ff',
  onPrimary: '#1b0c2b',
  text: '#f5efff',
  muted: '#d0c5df',
  faint: '#a99abf',
  success: '#a4d6bc',
  warning: '#e7c18a',
  danger: '#f1a6a2',
};

/** Intensity is the one thing color encodes on the calendar and the training block. */
export const intensityColor = { light: colors.success, moderate: colors.primary, hard: colors.warning };

const family = Platform.select({ ios: 'Helvetica Neue', web: '"Helvetica Neue", Helvetica, Arial, sans-serif', default: undefined });
export const type = StyleSheet.create({
  display: { fontFamily: family, fontSize: 46, lineHeight: 47, fontWeight: '700', letterSpacing: -2, color: colors.text },
  title: { fontFamily: family, fontSize: 27, lineHeight: 31, fontWeight: '700', letterSpacing: -.9, color: colors.text },
  heading: { fontFamily: family, fontSize: 19, lineHeight: 24, fontWeight: '700', letterSpacing: -.4, color: colors.text },
  body: { fontFamily: family, fontSize: 16, lineHeight: 23, color: colors.muted },
  strong: { fontFamily: family, fontSize: 16, lineHeight: 22, fontWeight: '700', letterSpacing: -.2, color: colors.text },
  small: { fontFamily: family, fontSize: 14, lineHeight: 20, color: colors.faint },
  label: { fontFamily: family, fontSize: 14, lineHeight: 19, fontWeight: '500', color: colors.muted },
});

export const radius = { control: 16, panel: 28, sheet: 34, pill: 999 };
export const gutter = 22;
/** Room for the floating navigation bar at the end of every screen. */
export const navClearance = 118;

export const motion = {
  spring: { damping: 24, stiffness: 240, mass: .9 },
  settle: { duration: 320, easing: Easing.bezier(.22, 1, .36, 1) },
};
