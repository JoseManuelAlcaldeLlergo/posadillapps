import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { IconName } from './categories';
import { radius, spacing, typography, useThemeColors } from './theme';

const SIZE = 48;

type Props = {
  icon: IconName;
  /** Read by the screen reader; the icon has no visible text. */
  label: string;
  onPress: () => void;
  /** Number shown on the icon, e.g. filters in use; hidden when 0 or absent. */
  badge?: number;
  /** Shown highlighted, e.g. while the panel it opens is open. */
  selected?: boolean;
};

/** Icon action in the header bar (`headerRight`). */
export function HeaderIconButton({ icon, label, onPress, badge, selected }: Props) {
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label} (${badge})` : label}
      accessibilityState={{ selected }}
      onPress={onPress}
      android_ripple={{ color: colors.ripple, borderless: true, radius: SIZE / 2 }}
      style={[styles.button, selected ? { backgroundColor: colors.primaryContainer } : null]}
    >
      <MaterialCommunityIcons
        name={icon}
        size={24}
        color={selected ? colors.onPrimaryContainer : colors.text}
      />
      {badge ? (
        <View style={[styles.badge, { backgroundColor: colors.primary }]}>
          <Text style={[typography.label, { color: colors.onPrimary }]}>{badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: SIZE,
    height: SIZE,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: spacing.xs,
    right: spacing.xs,
    minWidth: spacing.md + spacing.xs,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.pill,
    alignItems: 'center',
  },
});
