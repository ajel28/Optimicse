import { StyleSheet } from 'react-native';
import { Easing } from 'react-native-reanimated';
import regular from '../assets/fonts/SpecialGothic_400Regular.ttf';
import medium from '../assets/fonts/SpecialGothic_500Medium.ttf';
import bold from '../assets/fonts/SpecialGothic_700Bold.ttf';
import expanded from '../assets/fonts/SpecialGothicExpandedOne_400Regular.ttf';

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

/** Each cut is its own family, so no style also sets fontWeight: that would fake a second bold on top. */
export const fonts = { display: 'SpecialGothicExpandedOne', regular: 'SpecialGothic', medium: 'SpecialGothicMedium', bold: 'SpecialGothicBold' };
export const fontFiles = { [fonts.display]: expanded, [fonts.regular]: regular, [fonts.medium]: medium, [fonts.bold]: bold };
export const type = StyleSheet.create({
  display: { fontFamily: fonts.display, fontSize: 37, lineHeight: 41, letterSpacing: -.9, color: colors.text },
  title: { fontFamily: fonts.display, fontSize: 22, lineHeight: 28, letterSpacing: -.3, color: colors.text },
  heading: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 24, color: colors.text },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23, color: colors.muted },
  strong: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 22, color: colors.text },
  small: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.faint },
  label: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 19, color: colors.muted },
});

export const radius = { control: 16, panel: 28, sheet: 34, pill: 999 };
export const gutter = 22;
/** Room for the floating navigation bar at the end of every screen. */
export const navClearance = 118;

export const motion = {
  spring: { damping: 24, stiffness: 240, mass: .9 },
  settle: { duration: 320, easing: Easing.bezier(.22, 1, .36, 1) },
};
