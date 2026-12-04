import { MaterialCommunityIcons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { elevation, FAB_HEIGHT, radius, spacing, typography, useThemeColors } from '@/core/ui';

import { countText } from '../format';
import { censusSection } from '../section';

/** Active animals, floating at the bottom left of the census list. */
export function ActiveCount({ count }: { count: number }) {
  const colors = useThemeColors();
  return (
    <View
      accessible
      accessibilityLabel={countText(count, 'animal activo', 'animales activos')}
      style={[styles.pill, { backgroundColor: colors.surfaceContainerHigh }]}
    >
      <MaterialCommunityIcons
        name={censusSection.icon}
        size={24}
        color={colors.category[censusSection.category].accent}
      />
      <Text style={[typography.number, { color: colors.text }]}>
        {countText(count, 'activa', 'activas')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    minHeight: FAB_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: spacing.md,
    paddingRight: spacing.lg - spacing.xs,
    borderRadius: radius.xl,
    elevation: elevation.fab,
  },
});
