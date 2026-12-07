import { router, Stack } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { todayIso } from "@/core/dates";
import { db } from "@/core/db";
import {
  Button,
  confirmAsync,
  DateField,
  Notice,
  Screen,
  SelectField,
  spacing,
  SuggestionChips,
  TextField,
  typography,
  useThemeColors,
  type SelectOption,
} from "@/core/ui";

import { countText } from "../format";
import { SEX_LABELS } from "../labels";
import { listSheepFilterOptions, updateSheepBulk } from "../repository";
import type { SheepSex } from "../types";
import {
  describeBulkChanges,
  validateBulkEdit,
  type BulkEditErrors,
  type BulkEditValues,
} from "../validation";

/** Choice that leaves the field as it is in every animal. */
const KEEP = "keep";

const SEX_OPTIONS: SelectOption<SheepSex | typeof KEEP>[] = [
  { value: KEEP, label: "Sin cambiar" },
  { value: "female", label: SEX_LABELS.female },
  { value: "male", label: SEX_LABELS.male },
  { value: "unknown", label: SEX_LABELS.unknown },
];

const BIRTH_OPTIONS: SelectOption<"yes" | "no" | typeof KEEP>[] = [
  { value: KEEP, label: "Sin cambiar" },
  { value: "yes", label: "Sí" },
  { value: "no", label: "No" },
];

const empty: BulkEditValues = {
  sex: null,
  breed: "",
  groupName: "",
  birthDate: null,
  hasGivenBirth: null,
};

const asSuggestions = (names: string[]) =>
  names.map((name) => ({ id: name, name }));

type Props = { sheepIds: number[] };

/** The same values for several animals at once, e.g. the breed of the whole flock. */
export default function BulkEditScreen({ sheepIds }: Props) {
  const colors = useThemeColors();
  const [values, setValues] = useState(empty);
  const [errors, setErrors] = useState<BulkEditErrors>({});
  const [options] = useState(() => listSheepFilterOptions(db));
  const count = countText(sheepIds.length, "animal", "animales");

  const change = (patch: Partial<BulkEditValues>) => {
    setValues((current) => ({ ...current, ...patch }));
    setErrors({});
  };

  const onApply = async () => {
    const result = validateBulkEdit(values, todayIso());
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    const confirmed = await confirmAsync({
      title: `Cambiar ${count}`,
      message: `${describeBulkChanges(result.changes)}.\n\nEl resto de datos de cada animal no cambia.`,
      confirmLabel: "Cambiar",
    });
    if (!confirmed) return;
    updateSheepBulk(db, sheepIds, result.changes);
    router.back();
  };

  return (
    <Screen
      scroll
      footer={
        <Button
          label={`Cambiar ${count}`}
          icon="content-save-outline"
          onPress={onApply}
        />
      }
    >
      <Stack.Screen options={{ title: `Editar ${count}` }} />
      <Text style={[typography.body, { color: colors.text }]}>
        Rellena solo lo que quieras cambiar en todos. Lo que dejes vacío o en
        «Sin cambiar» se queda como está en cada animal.
      </Text>

      <SelectField
        label="Sexo"
        options={SEX_OPTIONS}
        value={values.sex ?? KEEP}
        onChange={(sex) => change({ sex: sex === KEEP ? null : sex })}
      />
      <View style={styles.group}>
        <TextField
          label="Raza"
          value={values.breed}
          onChangeText={(breed) => change({ breed })}
          placeholder="Sin cambiar"
          autoCapitalize="words"
        />
        <SuggestionChips
          items={asSuggestions(options.breeds)}
          query={values.breed}
          onSelect={(item) => change({ breed: item.name })}
        />
      </View>
      <View style={styles.group}>
        <TextField
          label="Lote o grupo"
          value={values.groupName}
          onChangeText={(groupName) => change({ groupName })}
          placeholder="Sin cambiar"
          autoCapitalize="sentences"
        />
        <SuggestionChips
          items={asSuggestions(options.groups)}
          query={values.groupName}
          onSelect={(item) => change({ groupName: item.name })}
        />
      </View>
      <DateField
        label="Fecha de nacimiento"
        value={values.birthDate}
        onChange={(birthDate) => change({ birthDate })}
        placeholder="Sin cambiar"
        clearable
        error={errors.birthDate}
      />
      <SelectField
        label="Ha parido"
        options={BIRTH_OPTIONS}
        value={
          values.hasGivenBirth === null
            ? KEEP
            : values.hasGivenBirth
              ? "yes"
              : "no"
        }
        onChange={(choice) =>
          change({ hasGivenBirth: choice === KEEP ? null : choice === "yes" })
        }
      />
      {errors.form ? <Notice tone="warning" message={errors.form} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.xs },
});
