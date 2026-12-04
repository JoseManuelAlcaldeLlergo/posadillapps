import { MaterialCommunityIcons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import type { IconName } from './categories';
import { radius, useThemeColors } from './theme';

type Props = {
  icon: IconName;
  focused: boolean;
};

/** Icon of a bottom tab: the active one sits on a tonal pill, as in Material 3. */
export function TabBarIcon({ icon, focused }: Props) {
  const colors = useThemeColors();
  return (
    <View style={[styles.pill, focused && { backgroundColor: colors.primaryContainer }]}>
      <MaterialCommunityIcons
        name={icon}
        size={24}
        color={focused ? colors.onPrimaryContainer : colors.textMuted}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    width: 64,
    height: 32,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
