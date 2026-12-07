import { useLocalSearchParams } from 'expo-router';

import BulkEditScreen from '@/modules/census/screens/BulkEditScreen';
import { parseSheepIds } from '@/modules/census/selection';

export default function BulkEditRoute() {
  const { ids } = useLocalSearchParams<{ ids?: string }>();
  return <BulkEditScreen sheepIds={parseSheepIds(ids)} />;
}
