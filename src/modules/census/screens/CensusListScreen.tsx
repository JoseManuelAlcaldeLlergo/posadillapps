import { router, useFocusEffect, useNavigation } from 'expo-router';
import { useCallback, useLayoutEffect, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, Text, View } from 'react-native';

import { db } from '@/core/db';
import {
  ActionChip,
  Chip,
  EmptyState,
  Fab,
  FAB_CLEARANCE,
  Screen,
  spacing,
  TextField,
  typography,
  useThemeColors,
} from '@/core/ui';

import { SheepRow } from '../components/SheepRow';
import { countText } from '../format';
import { countByStatus, listSheep, type SheepListItem } from '../repository';
import { censusSection } from '../section';
import { SHEEP_STATUSES, type SheepStatus } from '../types';

const FILTER_LABELS: Record<SheepStatus, string> = {
  active: 'Activas',
  pending_review: 'Pendientes',
  removed: 'Bajas',
};

const emptyCounts: Record<SheepStatus, number> = { active: 0, pending_review: 0, removed: 0 };

const openSheep = (id: number) =>
  router.push({ pathname: '/census/[id]', params: { id: String(id) } });
const openImport = () => router.push('/census/import');

export default function CensusListScreen() {
  const colors = useThemeColors();
  const navigation = useNavigation();
  const [code, setCode] = useState('');
  const [status, setStatus] = useState<SheepStatus | null>(null);
  const [animals, setAnimals] = useState<SheepListItem[]>([]);
  const [counts, setCounts] = useState(emptyCounts);

  useFocusEffect(
    useCallback(() => {
      setAnimals(listSheep(db, { code: code.trim() || null, status }));
      setCounts(countByStatus(db));
    }, [code, status]),
  );

  // Active animals in the header, always in sight.
  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Text
          accessibilityLabel={countText(counts.active, 'animal activo', 'animales activos')}
          style={[typography.number, styles.headerCount, { color: colors.text }]}
        >
          {countText(counts.active, 'activa', 'activas')}
        </Text>
      ),
    });
  }, [navigation, counts.active, colors.text]);

  const total = counts.active + counts.pending_review + counts.removed;
  const filtered = code.trim() !== '' || status !== null;

  return (
    <Screen
      insideTabs
      fab={total > 0 ? <Fab label="Importar" icon="file-upload-outline" onPress={openImport} /> : null}
    >
      {total > 0 ? (
        <View style={styles.toolbar}>
          <View style={styles.search}>
            <TextField
              label="Buscar por código"
              value={code}
              onChangeText={setCode}
              placeholder="Parte del código electrónico o del crotal"
              keyboardType="default"
              autoCapitalize="characters"
              autoCorrect={false}
              icon="magnify"
            />
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.chips}
          >
            <ActionChip label="Lecturas" icon="history" onPress={() => router.push('/census/readings')} />
            <View style={[styles.chipDivider, { backgroundColor: colors.outlineVariant }]} />
            <Chip
              label={`Todas (${total})`}
              selected={status === null}
              onPress={() => setStatus(null)}
              check={false}
            />
            {SHEEP_STATUSES.map((value) => (
              <Chip
                key={value}
                label={`${FILTER_LABELS[value]} (${counts[value]})`}
                selected={status === value}
                onPress={() => setStatus(status === value ? null : value)}
                check={false}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}
      <FlatList
        data={animals}
        keyExtractor={(animal) => String(animal.id)}
        renderItem={({ item }) => <SheepRow animal={item} onPress={openSheep} />}
        ItemSeparatorComponent={Separator}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={15}
        maxToRenderPerBatch={20}
        windowSize={11}
        removeClippedSubviews
        ListEmptyComponent={
          filtered ? (
            <EmptyState icon="filter-off-outline" title="No hay animales con estos filtros" />
          ) : (
            <EmptyState
              icon={censusSection.icon}
              tone={colors.category[censusSection.category]}
              title="El censo está vacío"
              message="Importa el fichero .txt del lector de microchips para dar de alta el rebaño."
              action={{ label: 'Importar desde fichero', icon: 'file-upload-outline', onPress: openImport }}
            />
          )
        }
      />
    </Screen>
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  toolbar: { paddingTop: spacing.md, gap: spacing.sm },
  search: { paddingHorizontal: spacing.md },
  // Vertical padding keeps the chips' enlarged touch area inside the scroll view.
  chips: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs, gap: spacing.sm, alignItems: 'center' },
  chipDivider: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch', marginVertical: spacing.sm },
  list: { padding: spacing.md, paddingTop: spacing.sm, paddingBottom: FAB_CLEARANCE, flexGrow: 1 },
  separator: { height: spacing.sm },
  headerCount: { paddingHorizontal: spacing.md },
});
