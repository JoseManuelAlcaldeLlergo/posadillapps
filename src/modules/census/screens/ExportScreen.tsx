import { Stack } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";

import { todayIso } from "@/core/dates";
import { db } from "@/core/db";
import { FarmCodeRequired, getFarmCode } from "@/core/farm";
import {
  Button,
  Checkbox,
  DateField,
  Notice,
  Screen,
  SectionHeader,
  spacing,
  TextField,
  typography,
  useThemeColors,
} from "@/core/ui";

import {
  buildCensusExport,
  censusExportFileName,
  type CensusExportProblem,
} from "../censusExport";
import {
  getExportSettings,
  listExportAnimals,
  saveExportSettings,
  type ExportSettings,
} from "../exportSettings";
import { countText } from "../format";
import { askToMarkUnknownSexAsFemale } from "../markUnknownSex";
import { shareCensusExport } from "../shareExport";

type Codes = Omit<ExportSettings, "defaultBirthDate">;
type CodeField = keyof Codes;

function problemText(problem: CensusExportProblem): string {
  switch (problem.kind) {
    case "missingBirthDate":
      return `${countText(problem.count, "animal no tiene", "animales no tienen")} fecha de nacimiento: indica la fecha de nacimiento por defecto.`;
    case "nationalNumberTooLarge":
      return `Estos códigos no caben en el formato del microchip y no se pueden exportar: ${problem.codes.join(", ")}.`;
  }
}

/** Census export in the format of the official census software, shared as a .txt. */
export default function ExportScreen() {
  const colors = useThemeColors();
  const [farmCode] = useState(() => getFarmCode(db));
  const [settings, setSettings] = useState<ExportSettings>(() =>
    getExportSettings(db),
  );
  const [identificationDate, setIdentificationDate] = useState<string | null>(
    todayIso(),
  );
  const [includePending, setIncludePending] = useState(false);
  const [operatorError, setOperatorError] = useState<string | undefined>();
  const [sharing, setSharing] = useState(false);

  // Bumped to reload the animals after marking those of unknown sex as females.
  const [version, setVersion] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `version` only triggers the reload
  const active = useMemo(() => listExportAnimals(db, false), [version]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `version` only triggers the reload
  const withPending = useMemo(() => listExportAnimals(db, true), [version]);
  const animals = includePending ? withPending : active;
  const pendingCount = withPending.length - active.length;
  const withoutBirthDate = animals.filter((animal) => !animal.birthDate).length;

  const result = useMemo(
    () =>
      buildCensusExport(animals, {
        ...settings,
        farmCode: farmCode ?? "",
        operatorCode: settings.operatorCode ?? "",
        identificationDate: identificationDate ?? "",
      }),
    [animals, settings, farmCode, identificationDate],
  );

  if (!farmCode) {
    return (
      <Screen>
        <Stack.Screen options={{ title: "Exportar censo" }} />
        <FarmCodeRequired />
      </Screen>
    );
  }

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
      await shareCensusExport(result.text, censusExportFileName(new Date()));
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
      <Text style={[typography.body, { color: colors.text }]}>
        Genera el .txt con el formato del programa oficial del censo, para
        enviarlo por correo, WhatsApp o guardarlo.
      </Text>

      <SectionHeader title="Animales" />
      <Text style={[typography.bodyStrong, { color: colors.text }]}>
        {countText(animals.length, "animal", "animales")} · explotación{" "}
        {farmCode}
      </Text>
      {pendingCount > 0 ? (
        <Checkbox
          label={`Incluir los pendientes de revisar (${pendingCount})`}
          checked={includePending}
          onChange={setIncludePending}
        />
      ) : null}
      <Text style={[typography.caption, { color: colors.textMuted }]}>
        Van las activas
        {pendingCount > 0 ? " y, si lo marcas, las pendientes de revisar" : ""};
        las bajas nunca.
      </Text>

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
        placeholder="Como aparece en la columna Tec"
        autoCapitalize="characters"
        autoCorrect={false}
        error={operatorError}
      />
      <View style={styles.group}>
        <DateField
          label={`Fecha de nacimiento por defecto (FNaci)${withoutBirthDate === 0 ? " (opcional)" : ""}`}
          value={settings.defaultBirthDate}
          onChange={(defaultBirthDate) =>
            setSettings((current) => ({ ...current, defaultBirthDate }))
          }
          clearable
        />
        <Text style={[typography.caption, { color: colors.textMuted }]}>
          {withoutBirthDate > 0
            ? withoutBirthDate === 1
              ? "Para el animal sin fecha de nacimiento en su ficha."
              : `Para los ${withoutBirthDate} animales sin fecha de nacimiento en su ficha.`
            : "Todos los animales tienen fecha de nacimiento."}
        </Text>
      </View>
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

      {result.ok && result.unknownSex > 0 ? (
        <Notice
          tone="warning"
          message={`${countText(result.unknownSex, "animal sin sexo indicado se exporta", "animales sin sexo indicado se exportan")} como hembra (02).`}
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
