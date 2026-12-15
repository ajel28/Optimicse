import { Pressable, StyleSheet, Text, View, type PressableProps } from 'react-native';
import { colors, styles } from '../App';
import { weeks, type Week } from './plan-model';

type ActionProps = Pick<PressableProps, 'onPress' | 'disabled' | 'accessibilityLabel'> & {
  label: string;
  selected?: boolean;
  primary?: boolean;
};

export function PlanAction({ label, selected, primary, disabled, accessibilityLabel, onPress }: ActionProps) {
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel}
    accessibilityState={{ disabled, selected }} disabled={disabled} onPress={onPress}
    style={[styles.choice, selected && styles.selectedChoice, primary && ui.primary, disabled && styles.disabled]}>
    <Text style={primary ? styles.accountButtonLabel : styles.choiceText}>{label}</Text>
  </Pressable>;
}

export function WeekPicker({ week, onChange, disabled }: {
  week: Week; onChange: (week: Week) => void; disabled?: boolean;
}) {
  return <View style={styles.choiceRow}>
    {weeks.map(value => <PlanAction key={value} label={'Week ' + value} selected={week === value}
      disabled={disabled} onPress={() => onChange(value)} />)}
  </View>;
}

const ui = StyleSheet.create({
  primary: { backgroundColor: colors.primary, borderColor: colors.primary, alignSelf: 'flex-start' },
});
