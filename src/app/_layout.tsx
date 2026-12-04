import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';

import { DatabaseProvider } from '@/core/db';
import { settingsEntries } from '@/core/settingsEntries';
import { categoryForRoute, useThemeColors } from '@/core/ui';
import { censusSection } from '@/modules/census';
import { modules } from '@/modules/registry';

const headerEntries = [...modules, censusSection, ...settingsEntries];

export default function RootLayout() {
  const colors = useThemeColors();

  // Root view behind the screens and the edge-to-edge system bars.
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(colors.background);
  }, [colors.background]);

  return (
    <DatabaseProvider>
      <StatusBar style="auto" />
      <Stack
        screenOptions={({ route }) => {
          // Screens of a module take its category color; others blend with the background.
          const category = categoryForRoute(route.name, headerEntries);
          return {
            headerStyle: {
              backgroundColor: category ? colors.category[category].container : colors.background,
            },
            headerShadowVisible: false,
            headerTintColor: colors.text,
            contentStyle: { backgroundColor: colors.background },
          };
        }}
      >
        {/* The two tabs draw their own headers; other screens open over them. */}
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      </Stack>
    </DatabaseProvider>
  );
}
