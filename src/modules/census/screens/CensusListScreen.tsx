import { router, useFocusEffect, useNavigation } from "expo-router";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { BackHandler, FlatList, StyleSheet, Text, View } from "react-native";

import { todayIso } from "@/core/dates";
import { db } from "@/core/db";
import {
  Button,
  Chip,
  ChipRow,
  DateRangeField,
  EmptyState,
  FilterGroup,
  Fab,
  FAB_CLEARANCE,
  HeaderIconButton,
  radius,
  Screen,
  spacing,
  TextField,
  typography,
  useThemeColors,
  type OptionalDateRange,
} from "@/core/ui";

import { ActiveCount } from "../components/ActiveCount";
import { SheepRow } from "../components/SheepRow";
import { monthsBefore, NOT_READ_MONTHS } from "../format";
import { SEX_LABELS } from "../labels";
import { askToMarkUnknownSexAsFemale } from "../markUnknownSex";
import {
  countByStatus,
  countUnknownSex,
  listSheep,
  listSheepFilterOptions,
  NO_VALUE,
  type SheepFilterOptions,
  type SheepListItem,
  type TextFilter,
} from "../repository";
import { censusSection } from "../section";
import { formatSheepIds } from "../selection";
import {
  SHEEP_SEXES,
  SHEEP_STATUSES,
  type SheepSex,
  type SheepStatus,
} from "../types";

const FILTER_LABELS: Record<SheepStatus, string> = {
  active: "Activas",
  pending_review: "Pendientes",
  removed: "Bajas",
};

const SEX_FILTER_LABELS: Record<SheepSex, string> = {
  female: "Hembras",
  male: "Machos",
  unknown: SEX_LABELS.unknown,
};

const emptyOptions: SheepFilterOptions = {
  breeds: [],
  groups: [],
  withoutBreed: false,
  withoutGroup: false,
};

const emptyCounts: Record<SheepStatus, number> = {
  active: 0,
  pending_review: 0,
  removed: 0,
};

const openSheep = (id: number) =>
  router.push({ pathname: "/census/[id]", params: { id: String(id) } });
const openImport = () => router.push("/census/import");
const openReadings = () => router.push("/census/readings");
const openExport = (ids?: Set<number>) =>
  router.push(
    ids
      ? { pathname: "/census/export", params: { ids: formatSheepIds(ids) } }
      : "/census/export",
  );
const openBulkEdit = (ids: Set<number>) =>
  router.push({
    pathname: "/census/bulk-edit",
    params: { ids: formatSheepIds(ids) },
  });

const noDates: OptionalDateRange = { from: null, to: null };

export default function CensusListScreen() {
  const colors = useThemeColors();
  const navigation = useNavigation();
  const [code, setCode] = useState("");
  const [status, setStatus] = useState<SheepStatus | null>(null);
  const [animals, setAnimals] = useState<SheepListItem[]>([]);
  const [counts, setCounts] = useState(emptyCounts);
  const [showFilters, setShowFilters] = useState(false);
  const [sex, setSex] = useState<SheepSex | null>(null);
  const [breed, setBreed] = useState<TextFilter>(null);
  const [groupName, setGroupName] = useState<TextFilter>(null);
  const [notReadMonths, setNotReadMonths] = useState<number | null>(null);
  const [hasGivenBirth, setHasGivenBirth] = useState<boolean | null>(null);
  const [born, setBorn] = useState<OptionalDateRange>(noDates);
  const [options, setOptions] = useState(emptyOptions);
  // Animals selected for bulk edit or export; null while not selecting.
  const [selected, setSelected] = useState<Set<number> | null>(null);
  const listRef = useRef<FlatList<SheepListItem>>(null);

  const [unknownSex, setUnknownSex] = useState(0);

  const reload = useCallback(() => {
    setAnimals(
      listSheep(db, {
        code: code.trim() || null,
        status,
        sex,
        breed,
        groupName,
        notReadSince: notReadMonths
          ? monthsBefore(todayIso(), notReadMonths)
          : null,
        hasGivenBirth,
        bornFrom: born.from,
        bornTo: born.to,
      }),
    );
    setCounts(countByStatus(db));
    setOptions(listSheepFilterOptions(db));
    setUnknownSex(countUnknownSex(db));
  }, [code, status, sex, breed, groupName, notReadMonths, hasGivenBirth, born]);
  useFocusEffect(reload);

  const selecting = selected !== null;
  const toggleSelected = useCallback(
    (id: number) =>
      setSelected((current) => {
        const next = new Set(current);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      }),
    [],
  );
  const startSelecting = useCallback(
    (id: number) => setSelected(new Set([id])),
    [],
  );
  // The system back button leaves the selection before leaving the screen.
  useFocusEffect(
    useCallback(() => {
      if (!selecting) return undefined;
      const subscription = BackHandler.addEventListener(
        "hardwareBackPress",
        () => {
          setSelected(null);
          return true;
        },
      );
      return () => subscription.remove();
    }, [selecting]),
  );

  const total = counts.active + counts.pending_review + counts.removed;
  const activeFilters = [
    sex,
    breed,
    groupName,
    notReadMonths,
    hasGivenBirth,
    born.from ?? born.to,
  ].filter((value) => value !== null).length;

  useLayoutEffect(() => {
    const toggleFilters = () => {
      // The panel is at the top of the list: bring it into view.
      if (!showFilters)
        listRef.current?.scrollToOffset({ offset: 0, animated: true });
      setShowFilters(!showFilters);
    };
    if (selected) {
      const allShown =
        animals.length > 0 &&
        animals.every((animal) => selected.has(animal.id));
      navigation.setOptions({
        headerTitle:
          selected.size === 1
            ? "1 seleccionada"
            : `${selected.size} seleccionadas`,
        headerLeft: () => (
          <View style={styles.headerStart}>
            <HeaderIconButton
              icon="close"
              label="Dejar de seleccionar"
              onPress={() => setSelected(null)}
            />
          </View>
        ),
        headerRight: () => (
          <View style={styles.headerActions}>
            <HeaderIconButton
              icon={allShown ? "select-off" : "select-all"}
              label={
                allShown
                  ? "Quitar las del listado"
                  : "Seleccionar las del listado"
              }
              onPress={() =>
                setSelected((current) => {
                  const next = new Set(current);
                  for (const animal of animals) {
                    if (allShown) next.delete(animal.id);
                    else next.add(animal.id);
                  }
                  return next;
                })
              }
            />
            {selected.size > 0 ? (
              <>
                <HeaderIconButton
                  icon="pencil-outline"
                  label="Editar las seleccionadas"
                  onPress={() => openBulkEdit(selected)}
                />
                <HeaderIconButton
                  icon="file-export-outline"
                  label="Exportar las seleccionadas"
                  onPress={() => openExport(selected)}
                />
              </>
            ) : null}
          </View>
        ),
      });
      return;
    }
    navigation.setOptions({
      headerTitle: censusSection.title,
      headerLeft: undefined,
      headerRight:
        total > 0
          ? () => (
              <View style={styles.headerActions}>
                <HeaderIconButton
                  icon="checkbox-multiple-marked-outline"
                  label="Seleccionar"
                  onPress={() => setSelected(new Set())}
                />
                <HeaderIconButton
                  icon="file-export-outline"
                  label="Exportar"
                  onPress={() => openExport()}
                />
                <HeaderIconButton
                  icon="history"
                  label="Lecturas"
                  onPress={openReadings}
                />
                <HeaderIconButton
                  icon="filter-variant"
                  label="Filtros"
                  onPress={toggleFilters}
                  badge={activeFilters}
                  selected={showFilters}
                />
              </View>
            )
          : undefined,
    });
  }, [navigation, total, activeFilters, showFilters, selected, animals]);
  const filtered = code.trim() !== "" || status !== null || activeFilters > 0;
  const clearFilters = () => {
    setSex(null);
    setBreed(null);
    setGroupName(null);
    setNotReadMonths(null);
    setHasGivenBirth(null);
    setBorn(noDates);
  };

  const toolbar =
    total > 0 ? (
      <View style={styles.toolbar}>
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
        <ChipRow>
          {SHEEP_STATUSES.map((value) => (
            <Chip
              key={value}
              // Active animals are counted in the floating counter.
              label={
                value === "active"
                  ? FILTER_LABELS[value]
                  : `${FILTER_LABELS[value]} (${counts[value]})`
              }
              selected={status === value}
              onPress={() => setStatus(status === value ? null : value)}
              check={false}
            />
          ))}
        </ChipRow>
        {showFilters ? (
          <View
            style={[styles.panel, { backgroundColor: colors.surfaceContainer }]}
          >
            <FilterGroup label="Sexo">
              <Chip
                label="Todos"
                selected={sex === null}
                onPress={() => setSex(null)}
              />
              {SHEEP_SEXES.map((value) => (
                <Chip
                  key={value}
                  label={SEX_FILTER_LABELS[value]}
                  selected={sex === value}
                  onPress={() => setSex(sex === value ? null : value)}
                />
              ))}
            </FilterGroup>
            {unknownSex > 0 ? (
              <Button
                label={`Marcar las ${unknownSex} sin sexo como hembras`}
                variant="text"
                icon="gender-female"
                onPress={async () => {
                  if ((await askToMarkUnknownSexAsFemale(unknownSex)) > 0)
                    reload();
                }}
              />
            ) : null}
            <TextChoices
              label="Raza"
              allLabel="Todas"
              values={options.breeds}
              withoutLabel={options.withoutBreed ? "Sin raza" : null}
              value={breed}
              onChange={setBreed}
            />
            <TextChoices
              label="Lote o grupo"
              allLabel="Todos"
              values={options.groups}
              withoutLabel={options.withoutGroup ? "Sin lote" : null}
              value={groupName}
              onChange={setGroupName}
            />
            <FilterGroup label="Sin leer desde hace">
              <Chip
                label="Cualquiera"
                selected={notReadMonths === null}
                onPress={() => setNotReadMonths(null)}
              />
              {NOT_READ_MONTHS.map((months) => (
                <Chip
                  key={months}
                  label={
                    months === 1 ? "Más de 1 mes" : `Más de ${months} meses`
                  }
                  selected={notReadMonths === months}
                  onPress={() =>
                    setNotReadMonths(notReadMonths === months ? null : months)
                  }
                />
              ))}
            </FilterGroup>
            <FilterGroup label="Ha parido">
              <Chip
                label="Todas"
                selected={hasGivenBirth === null}
                onPress={() => setHasGivenBirth(null)}
              />
              <Chip
                label="Han parido"
                selected={hasGivenBirth === true}
                onPress={() =>
                  setHasGivenBirth(hasGivenBirth === true ? null : true)
                }
              />
              <Chip
                label="No han parido"
                selected={hasGivenBirth === false}
                onPress={() =>
                  setHasGivenBirth(hasGivenBirth === false ? null : false)
                }
              />
            </FilterGroup>
            <View style={styles.dates}>
              <Text style={[typography.captionStrong, { color: colors.text }]}>
                Fecha de nacimiento
              </Text>
              <DateRangeField
                value={born}
                onChange={setBorn}
                optional
                presets={false}
              />
            </View>
            <View style={styles.panelActions}>
              {activeFilters ? (
                <Button
                  label="Quitar filtros"
                  variant="text"
                  icon="filter-off-outline"
                  onPress={clearFilters}
                />
              ) : null}
              <Button
                label="Cerrar"
                variant="text"
                icon="chevron-up"
                onPress={() => setShowFilters(false)}
              />
            </View>
          </View>
        ) : null}
      </View>
    ) : undefined;

  return (
    <Screen
      insideTabs
      fab={
        total > 0 && !selecting ? (
          <Fab
            label="Importar"
            icon="file-upload-outline"
            onPress={openImport}
          />
        ) : null
      }
      fabStart={
        total > 0 && !selecting ? <ActiveCount count={counts.active} /> : null
      }
    >
      <FlatList
        ref={listRef}
        data={animals}
        keyExtractor={(animal) => String(animal.id)}
        renderItem={({ item }) => (
          <SheepRow
            animal={item}
            onPress={selecting ? toggleSelected : openSheep}
            // Always set: without it, releasing a long press also counts as a tap.
            onLongPress={selecting ? toggleSelected : startSelecting}
            selected={selected ? selected.has(item.id) : undefined}
          />
        )}
        extraData={selected}
        ListHeaderComponent={toolbar}
        ListHeaderComponentStyle={styles.header}
        ItemSeparatorComponent={Separator}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={15}
        maxToRenderPerBatch={20}
        windowSize={11}
        removeClippedSubviews
        ListEmptyComponent={
          filtered ? (
            <EmptyState
              icon="filter-off-outline"
              title="No hay animales con estos filtros"
            />
          ) : (
            <EmptyState
              icon={censusSection.icon}
              tone={colors.category[censusSection.category]}
              title="El censo está vacío"
              message="Importa el fichero .txt del lector de microchips para dar de alta el rebaño."
              action={{
                label: "Importar desde fichero",
                icon: "file-upload-outline",
                onPress: openImport,
              }}
            />
          )
        }
      />
    </Screen>
  );
}

type TextChoicesProps = {
  label: string;
  allLabel: string;
  values: string[];
  /** Label of the «without a value» choice; null when every animal has one. */
  withoutLabel: string | null;
  value: TextFilter;
  onChange: (value: TextFilter) => void;
};

/** Filter by an optional text field: hidden while no animal has a value. */
function TextChoices({
  label,
  allLabel,
  values,
  withoutLabel,
  value,
  onChange,
}: TextChoicesProps) {
  if (values.length === 0) return null;
  return (
    <FilterGroup label={label}>
      <Chip
        label={allLabel}
        selected={value === null}
        onPress={() => onChange(null)}
      />
      {values.map((option) => (
        <Chip
          key={option}
          label={option}
          selected={value === option}
          onPress={() => onChange(value === option ? null : option)}
        />
      ))}
      {withoutLabel ? (
        <Chip
          label={withoutLabel}
          selected={value === NO_VALUE}
          onPress={() => onChange(value === NO_VALUE ? null : NO_VALUE)}
        />
      ) : null}
    </FilterGroup>
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  toolbar: { gap: spacing.md },
  header: { marginBottom: spacing.md },
  panel: { borderRadius: radius.lg, padding: spacing.md, gap: spacing.md },
  list: { padding: spacing.md, paddingBottom: FAB_CLEARANCE, flexGrow: 1 },
  separator: { height: spacing.sm },
  headerStart: { paddingLeft: spacing.xs },
  dates: { gap: spacing.sm },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingRight: spacing.sm,
  },
  panelActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    flexWrap: "wrap",
  },
});
