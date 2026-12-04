import { Stack } from 'expo-router';

import FarmScreen from '@/core/farm/FarmScreen';

/** The Explotación tab opened over a form that needs the farm code, so going back returns to it. */
export default function FarmSettingsRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Explotación' }} />
      <FarmScreen />
    </>
  );
}
