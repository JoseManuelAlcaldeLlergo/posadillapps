import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppHeaderTitle, spacing, TabBarIcon, typography, useThemeColors } from '@/core/ui';
import { censusSection } from '@/modules/census';

/** Height of the Material 3 navigation bar, above the system navigation bar. */
const TAB_BAR_HEIGHT = 80;

/** Bottom navigation: Documentación (the record modules), Censo and Explotación (farm data). */
export default function TabsLayout() {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShadowVisible: false,
        headerTintColor: colors.text,
        sceneStyle: { backgroundColor: colors.background },
        tabBarStyle: {
          backgroundColor: colors.surfaceContainer,
          borderTopWidth: 0,
          elevation: 0,
          height: TAB_BAR_HEIGHT + insets.bottom,
          paddingTop: spacing.sm + spacing.xs,
          paddingBottom: insets.bottom + spacing.md,
        },
        tabBarItemStyle: { minHeight: 48 },
        tabBarLabelStyle: { ...typography.label, marginTop: spacing.xs },
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.textMuted,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Documentación',
          headerTitle: () => <AppHeaderTitle title="PosadillApps" />,
          headerStyle: { backgroundColor: colors.background },
          tabBarIcon: ({ focused }) => <TabBarIcon icon="file-document-multiple" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="census"
        options={{
          title: censusSection.title,
          headerStyle: { backgroundColor: colors.category[censusSection.category].container },
          tabBarIcon: ({ focused }) => <TabBarIcon icon={censusSection.icon} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="farm"
        options={{
          title: 'Explotación',
          headerStyle: { backgroundColor: colors.category.settings.container },
          tabBarIcon: ({ focused }) => <TabBarIcon icon="barn" focused={focused} />,
        }}
      />
    </Tabs>
  );
}
