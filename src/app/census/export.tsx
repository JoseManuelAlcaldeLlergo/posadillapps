import { useLocalSearchParams } from 'expo-router';

import ExportScreen from '@/modules/census/screens/ExportScreen';
import { parseSheepIds } from '@/modules/census/selection';

export default function ExportRoute() {
  const { ids } = useLocalSearchParams<{ ids?: string }>();
  const sheepIds = parseSheepIds(ids);
  return <ExportScreen sheepIds={sheepIds.length > 0 ? sheepIds : undefined} />;
}
