import { useLocalSearchParams } from 'expo-router';

import SheepDetailScreen from '@/modules/census/screens/SheepDetailScreen';

export default function SheepRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <SheepDetailScreen key={id} sheepId={Number(id)} />;
}
