import { Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import { db } from '@/core/db';
import { DateBadge, EmptyState, ListItem, Screen, spacing, useThemeColors } from '@/core/ui';

import { countText } from '../format';
import { listReadings } from '../repository';
import type { CensusReading } from '../schema';
import { censusSection } from '../section';

/** Summary lines of a reading, as shown in the history. */
function readingLines(reading: CensusReading): string[] {
  return [
    [
      countText(reading.totalRead, 'leído', 'leídos'),
      countText(reading.newCount, 'nuevo', 'nuevos'),
      countText(reading.confirmedCount, 'confirmado', 'confirmados'),
    ].join(' · '),
    [
      countText(reading.notReadCount, 'no leído', 'no leídos'),
      countText(reading.errorCount, 'error', 'errores'),
      countText(reading.duplicateCount, 'duplicado', 'duplicados'),
      reading.removedReadCount > 0 ? countText(reading.removedReadCount, 'leído con baja', 'leídos con baja') : null,
    ]
      .filter(Boolean)
      .join(' · '),
  ];
}

export default function ReadingsScreen() {
  const colors = useThemeColors();
  const [readings, setReadings] = useState<CensusReading[]>([]);

  useFocusEffect(
    useCallback(() => {
      setReadings(listReadings(db));
    }, []),
  );

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Historial de lecturas' }} />
      <FlatList
        data={readings}
        keyExtractor={(reading) => String(reading.id)}
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={Separator}
        renderItem={({ item }) => (
          <ListItem leading={<DateBadge date={item.date} />} title={item.fileName} lines={readingLines(item)} />
        )}
        ListEmptyComponent={
          <EmptyState
            icon="history"
            tone={colors.category[censusSection.category]}
            title="Todavía no hay lecturas"
            message="Cada fichero que importes quedará aquí con su resumen."
          />
        }
      />
    </Screen>
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  list: { padding: spacing.md, flexGrow: 1 },
  separator: { height: spacing.sm },
});
