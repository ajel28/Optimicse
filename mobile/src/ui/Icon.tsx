import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { colors } from '../theme';

type Names = Exclude<SymbolViewProps['name'], string>;
const symbols = {
  home: { ios: 'house.fill', android: 'home', web: 'home' },
  training: { ios: 'waveform.path.ecg', android: 'monitor_heart', web: 'monitor_heart' },
  plan: { ios: 'calendar', android: 'calendar_month', web: 'calendar_month' },
  drills: { ios: 'scope', android: 'target', web: 'target' },
  profile: { ios: 'person.crop.circle', android: 'person', web: 'person' },
  plus: { ios: 'plus', android: 'add', web: 'add' },
  minus: { ios: 'minus', android: 'remove', web: 'remove' },
  check: { ios: 'checkmark', android: 'check', web: 'check' },
  close: { ios: 'xmark', android: 'close', web: 'close' },
  back: { ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' },
  forward: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  down: { ios: 'chevron.down', android: 'keyboard_arrow_down', web: 'keyboard_arrow_down' },
  bookmark: { ios: 'bookmark', android: 'bookmark_add', web: 'bookmark_add' },
  bookmarked: { ios: 'bookmark.fill', android: 'bookmark_added', web: 'bookmark_added' },
  heart: { ios: 'heart.text.square', android: 'ecg_heart', web: 'ecg_heart' },
  open: { ios: 'arrow.up.right', android: 'open_in_new', web: 'open_in_new' },
  share: { ios: 'square.and.arrow.up', android: 'share', web: 'share' },
  refresh: { ios: 'arrow.clockwise', android: 'refresh', web: 'refresh' },
  team: { ios: 'person.3.fill', android: 'groups', web: 'groups' },
  spark: { ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' },
  lock: { ios: 'lock.fill', android: 'lock', web: 'lock' },
} satisfies Record<string, Names>;
export type IconName = keyof typeof symbols;

export default function Icon({ name, size = 20, color = colors.text }: { name: IconName; size?: number; color?: string }) {
  return <SymbolView name={symbols[name]} size={size} tintColor={color} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />;
}
