import { Stack } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";

import { todayIso } from "@/core/dates";
import { db } from "@/core/db";
import { formatDate } from "@/core/export";
import { FarmCodeRequired, getFarmCode } from "@/core/farm";
import {
  Button,
  Checkbox,
  DateField,
  Notice,
  Screen,
  SectionHeader,
  SegmentedControl,
  SelectField,
  spacing,
  TextField,
  typography,
  useThemeColors,
  type SelectOption,
} from "@/core/ui";

import {
  buildCensusExport,
  buildUnitransferExport,
  censusExportFileName,
  unitransferFileName,
  type CensusExportProblem,
} from "../censusExport";
import {
  getExportSettings,
  listExportAnimals,
  listReadingExportAnimals,
  listSelectedExportAnimals,
  saveExportSettings,
  type ExportSettings,
} from "../exportSettings";
import { countText } from "../format";
import { askToMarkUnknownSexAsFemale } from "../markUnknownSex";
import { listReadings } from "../repository";
import { shareCensusExport } from "../shareExport";

type Codes = Omit<ExportSettings, "defaultBirthDate">;
type CodeField = keyof Codes;

type Format = "census" | "unitransfer";

const FORMATS: SelectOption<Format>[] = [
  { value: "census", label: "Censo (PIGGAN)" },
  { value: "unitransfer", label: "UNITRANSFER" },
];

/** Besides a reading's id: the whole census, or the animals selected in the list. */
const WHOLE_CENSUS = "census";
const SELECTED = "selected";

function problemText(problem: CensusExportProblem): string {
  switch (problem.kind) {
    case "missingBirthDate":
      return `${countText(problem.count, "animal no tiene", "animales no tienen")} fecha de nacimiento: indica la fecha de nacimiento por defecto.`;
    case "nationalNumberTooLarge":
      return `Estos códigos no caben en el formato del microchip y no se pueden exportar: ${problem.codes.join(", ")}.`;
  }
}

type Props = {
  /** Animals selected in the list: then they are what is exported by default. */
  sheepIds?: number[];
};

/**
 * Export of a recount: the census file to upload to PIGGAN, or the
 * intermediate file for UNITRANSFER, shared as a .txt.
 */
export default function ExportScreen({ sheepIds }: Props) {
  const colors = useThemeColors();
  const [selectedIds] = useState(() => sheepIds ?? []);
  // Most recent reading among the selected animals: the date of their recount.
  const [selectedReadAt] = useState(() =>
    selectedIds.length > 0
      ? listSelectedExportAnimals(db, selectedIds).lastReadAt
      : null,
  );
  const [farmCode] = useState(() => getFarmCode(db));
  const [readings] = useState(() => listReadings(db));
  const [settings, setSettings] = useState<ExportSettings>(() =>
    getExportSettings(db),
  );
  const [format, setFormat] = useState<Format>("census");
  const [source, setSource] = useState<string>(
    selectedIds.length > 0
      ? SELECTED
      : readings[0]
        ? String(readings[0].id)
        : WHOLE_CENSUS,
  );
  const reading = readings.find((item) => String(item.id) === source);
  // The date of the recount: the reading's, that of the selected animals, or today.
  const dateOf = (value: string) =>
    value === SELECTED
      ? (selectedReadAt ?? todayIso())
      : (readings.find((item) => String(item.id) === value)?.date ??
        todayIso());
  const [identificationDate, setIdentificationDate] = useState<string | null>(
    () => dateOf(source),
  );
  const [includePending, setIncludePending] = useState(false);
  const [operatorError, setOperatorError] = useState<string | undefined>();
  const [sharing, setSharing] = useState(false);

  // Bumped to reload the animals after marking those of unknown sex as females.
  const [version, setVersion] = useState(0);
  const { animals, removed, pendingCount } = useMemo(() => {
    if (source === SELECTED) {
      return { ...listSelectedExportAnimals(db, selectedIds), pendingCount: 0 };
    }
    if (reading) {
      return { ...listReadingExportAnimals(db, reading.id), pendingCount: 0 };
    }
    const active = listExportAnimals(db, false);
    const withPending = listExportAnimals(db, true);
    return {
      animals: includePending ? withPending : active,
      removed: 0,
      pendingCount: withPending.length - active.length,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `version` only triggers the reload
  }, [source, reading, selectedIds, includePending, version]);
  const withoutBirthDate = animals.filter((animal) => !animal.birthDate).length;

  const result = useMemo(() => {
    const options = {
      ...settings,
      farmCode: farmCode ?? "",
      operatorCode: settings.operatorCode ?? "",
      identificationDate: identificationDate ?? "",
    };
    return format === "census"
      ? buildCensusExport(animals, options)
      : buildUnitransferExport(animals, options);
  }, [format, animals, settings, farmCode, identificationDate]);

  if (!farmCode) {
    return (
      <Screen>
        <Stack.Screen options={{ title: "Exportar censo" }} />
        <FarmCodeRequired />
      </Screen>
    );
  }

  const sourceOptions: SelectOption<string>[] = [
    ...(selectedIds.length > 0
      ? [
          {
            value: SELECTED,
            label: `Seleccionadas en el listado (${selectedIds.length})`,
          },
        ]
      : []),
    ...readings.map((item) => ({
      value: String(item.id),
      label: `Lectura del ${formatDate(item.date)} (${countText(item.totalRead, "leída", "leídas")})`,
    })),
    { value: WHOLE_CENSUS, label: "Todo el censo, sin lectura" },
  ];

  const onSourceChange = (value: string) => {
    setSource(value);
    setIdentificationDate(dateOf(value));
  };

  const code = (field: CodeField) => ({
    value: settings[field] ?? "",
    onChangeText: (text: string) =>
      setSettings((current) => ({ ...current, [field]: text })),
  });

  const onShare = async () => {
    if (!settings.operatorCode?.trim()) {
      setOperatorError("Escribe el código del técnico");
      return;
    }
    if (!result.ok || !identificationDate) return;
    setSharing(true);
    try {
      setSettings(saveExportSettings(db, settings));
      await shareCensusExport(
        result.text,
        format === "census"
          ? censusExportFileName(new Date())
          : unitransferFileName(identificationDate),
      );
    } catch (error) {
      Alert.alert(
        "No se pudo exportar",
        error instanceof Error ? error.message : String(error),
      );
    } finally {
      setSharing(false);
    }
  };

  return (
    <Screen
      scroll
      footer={
        <Button
          label={
            result.ok
              ? `Compartir fichero (${result.rows})`
              : "Compartir fichero"
          }
          icon="share-variant-outline"
          onPress={onShare}
          loading={sharing}
          disabled={
            !result.ok || !identificationDate || animals.length === 0 || sharing
          }
        />
      }
    >
      <Stack.Screen options={{ title: "Exportar censo" }} />
      <View style={styles.group}>
        <SegmentedControl
          options={FORMATS}
          value={format}
          onChange={setFormat}
          accessibilityLabel="Formato del fichero"
        />
        <Text style={[typography.caption, { color: colors.textMuted }]}>
          {format === "census"
            ? "El fichero final, para subir a PIGGAN."
            : "El fichero intermedio, para pasarlo por UNITRANSFER y que este genere el de PIGGAN."}
        </Text>
      </View>

      <SectionHeader title="Animales" />
      <SelectField
        label="Recensado"
        options={sourceOptions}
        value={source}
        onChange={onSourceChange}
      />
      <Text style={[typography.bodyStrong, { color: colors.text }]}>
        {countText(animals.length, "animal", "animales")} · explotación{" "}
        {farmCode}
      </Text>
      {source === SELECTED || reading ? (
        <Text style={[typography.caption, { color: colors.textMuted }]}>
          {source === SELECTED
            ? "Las que elegiste en el listado"
            : "Los leídos en esa lectura"}
          {removed > 0
            ? `, menos ${countText(removed, "que está de baja", "que están de baja")}`
            : ""}
          .
        </Text>
      ) : (
        <>
          {pendingCount > 0 ? (
            <Checkbox
              label={`Incluir los pendientes de revisar (${pendingCount})`}
              checked={includePending}
              onChange={setIncludePending}
            />
          ) : null}
          <Text style={[typography.caption, { color: colors.textMuted }]}>
            Van las activas
            {pendingCount > 0
              ? " y, si lo marcas, las pendientes de revisar"
              : ""}
            ; las bajas nunca.
          </Text>
        </>
      )}

      <DateField
        label="Fecha de identificación (FId)"
        value={identificationDate}
        onChange={setIdentificationDate}
        error={identificationDate ? undefined : "Indica la fecha"}
      />

      <SectionHeader title="Datos del fichero" />
      <Text style={[typography.caption, { color: colors.textMuted }]}>
        Iguales para todos los animales. Se guardan para la próxima exportación.
      </Text>
      <TextField
        label="Código del técnico (Tec)"
        {...code("operatorCode")}
        onChangeText={(text) => {
          setSettings((current) => ({ ...current, operatorCode: text }));
          setOperatorError(undefined);
        }}
        autoCapitalize="characters"
        autoCorrect={false}
        error={operatorError}
      />
      <View style={styles.group}>
        <DateField
          label="Fecha de nacimiento por defecto (FNaci)"
          value={settings.defaultBirthDate}
          onChange={(defaultBirthDate) =>
            setSettings((current) => ({ ...current, defaultBirthDate }))
          }
        />
        <Text style={[typography.caption, { color: colors.textMuted }]}>
          {withoutBirthDate > 0
            ? withoutBirthDate === 1
              ? "Para el animal sin fecha de nacimiento en su ficha."
              : `Para los ${withoutBirthDate} animales sin fecha de nacimiento en su ficha.`
            : "Todos los animales tienen fecha de nacimiento."}
        </Text>
      </View>
      {format === "census" ? (
        <>
          <TextField
            label="Código de raza (Raza)"
            {...code("breedCode")}
            keyboardType="number-pad"
          />
          <TextField
            label="Especie (Espe)"
            {...code("speciesCode")}
            keyboardType="number-pad"
            example="04 (ovino)"
          />
          <TextField
            label="Espe_ID"
            {...code("speciesId")}
            keyboardType="number-pad"
          />
          <TextField
            label="Tipo de identificación (Tipo_Iden)"
            {...code("identificationType")}
            keyboardType="number-pad"
          />
        </>
      ) : (
        <Text style={[typography.caption, { color: colors.textMuted }]}>
          Van con «Merina», «Bl Celt» y «BCr», como en los ficheros de la
          explotación.
        </Text>
      )}

      {result.ok && result.unknownSex > 0 ? (
        <Notice
          tone="warning"
          message={`${countText(result.unknownSex, "animal sin sexo indicado se exporta", "animales sin sexo indicado se exportan")} como hembra.`}
          action={{
            label: "Marcarlas como hembras",
            onPress: async () => {
              if ((await askToMarkUnknownSexAsFemale(result.unknownSex)) > 0)
                setVersion((v) => v + 1);
            },
          }}
        />
      ) : null}
      {!result.ok
        ? result.problems.map((problem) => (
            <Notice
              key={problem.kind}
              tone="danger"
              message={problemText(problem)}
            />
          ))
        : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.xs },
});
