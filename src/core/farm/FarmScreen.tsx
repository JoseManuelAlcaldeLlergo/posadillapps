import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { db } from "../db";
import {
  describeLastBackup,
  type LastBackupStatus,
} from "../settings/lastBackup";
import { getLastBackupAt } from "../settings/repository";
import {
  ActionChip,
  Button,
  ChipRow,
  confirmAsync,
  radius,
  Screen,
  SectionHeader,
  spacing,
  TextField,
  typography,
  useThemeColors,
} from "../ui";
import {
  addProductiveUnit,
  deleteProductiveUnit,
  DuplicateNameError,
  FARM_PROFILE_FIELDS,
  getFarmProfile,
  listProductiveUnits,
  moveProductiveUnit,
  normalizeFarmProfile,
  saveFarmProfile,
  type FarmProfile,
} from "./repository";
import type { ProductiveUnit } from "./schema";

type FormValues = Record<keyof FarmProfile, string>;

const toForm = (profile: FarmProfile): FormValues =>
  Object.fromEntries(
    FARM_PROFILE_FIELDS.map((field) => [field, profile[field] ?? ""]),
  ) as FormValues;

type Props = {
  /** The Explotación tab; otherwise the same screen opened over a form that needs the farm code. */
  insideTabs?: boolean;
};

/** Data of the farm reused across the app, productive units and backup. */
export default function FarmScreen({ insideTabs }: Props) {
  const colors = useThemeColors();
  const [saved, setSaved] = useState<FarmProfile>(() => getFarmProfile(db));
  const [form, setForm] = useState<FormValues>(() => toForm(saved));
  const [units, setUnits] = useState<ProductiveUnit[]>([]);
  const [unitName, setUnitName] = useState("");
  const [unitError, setUnitError] = useState<string | undefined>();

  const [backup, setBackup] = useState<LastBackupStatus | null>(null);

  const reloadUnits = useCallback(() => setUnits(listProductiveUnits(db)), []);
  useFocusEffect(
    useCallback(() => {
      reloadUnits();
      setBackup(describeLastBackup(getLastBackupAt(db)));
    }, [reloadUnits]),
  );
  const backupIconColor =
    !backup || backup.level === "ok"
      ? colors.category.settings.accent
      : backup.level === "never"
        ? colors.danger
        : colors.warning;

  const normalized = normalizeFarmProfile(form);
  const changed = FARM_PROFILE_FIELDS.some(
    (field) => normalized[field] !== saved[field],
  );

  const field = (name: keyof FarmProfile) => ({
    value: form[name],
    onChangeText: (text: string) =>
      setForm((current) => ({ ...current, [name]: text })),
  });

  const onSave = () => {
    const profile = saveFarmProfile(db, form);
    setSaved(profile);
    setForm(toForm(profile));
  };

  const onAddUnit = () => {
    if (!unitName.trim()) {
      setUnitError("Escribe el nombre de la unidad productiva");
      return;
    }
    try {
      addProductiveUnit(db, unitName);
      setUnitName("");
      setUnitError(undefined);
      reloadUnits();
    } catch (e) {
      if (e instanceof DuplicateNameError)
        setUnitError("Esa unidad productiva ya está en la lista");
      else throw e;
    }
  };

  const onDeleteUnit = async (unit: ProductiveUnit) => {
    const confirmed = await confirmAsync({
      title: "Borrar unidad productiva",
      message: `¿Borrar «${unit.name}» de la lista? Los registros ya guardados no cambian.`,
      confirmLabel: "Borrar",
      destructive: true,
    });
    if (!confirmed) return;
    deleteProductiveUnit(db, unit.id);
    reloadUnits();
  };

  const onMoveUnit = (unit: ProductiveUnit, direction: -1 | 1) => {
    moveProductiveUnit(db, unit.id, direction);
    reloadUnits();
  };

  return (
    <Screen
      scroll
      insideTabs={insideTabs}
      // Only while there is something to save, so the tab does not carry an idle bar.
      footer={
        changed ? (
          <Button
            label="Guardar cambios"
            icon="content-save-outline"
            onPress={onSave}
          />
        ) : undefined
      }
    >
      <SectionHeader title="Datos de la explotación" />
      <Text style={[typography.caption, { color: colors.textMuted }]}>
        Se usan en toda la app. Los registros ya guardados conservan los datos
        con los que se crearon.
      </Text>
      <TextField
        label="Nombre"
        optional
        example="Las Posadillas"
        autoCapitalize="words"
        {...field("name")}
      />
      <View style={styles.group}>
        <TextField
          label="Código de explotación (REGA)"
          example="ES000000000000"
          autoCapitalize="characters"
          autoCorrect={false}
          {...field("farmCode")}
        />
        {!saved.farmCode ? (
          <Text style={[typography.caption, { color: colors.textMuted }]}>
            Sin código no se pueden crear los registros que lo llevan (higiene,
            limpieza y desinfección).
          </Text>
        ) : null}
      </View>
      <TextField
        label="Titular"
        optional
        autoCapitalize="words"
        {...field("holderName")}
      />
      <TextField
        label="NIF o CIF del titular"
        optional
        example="12345678Z"
        autoCapitalize="characters"
        autoCorrect={false}
        {...field("holderTaxId")}
      />
      <TextField
        label="Dirección o paraje"
        optional
        autoCapitalize="sentences"
        {...field("address")}
      />
      <TextField
        label="Municipio"
        optional
        autoCapitalize="words"
        {...field("municipality")}
      />
      <TextField
        label="Provincia"
        optional
        autoCapitalize="words"
        {...field("province")}
      />

      <SectionHeader title="Unidades productivas" />
      <Text style={[typography.caption, { color: colors.textMuted }]}>
        Se ofrecen como sugerencias al rellenar los registros.
      </Text>
      {units.length === 0 ? (
        <Text style={[typography.body, { color: colors.textMuted }]}>
          Todavía no hay unidades productivas.
        </Text>
      ) : (
        units.map((unit, index) => (
          <View
            key={unit.id}
            style={[styles.unit, { backgroundColor: colors.surfaceContainer }]}
          >
            <Text style={[typography.bodyStrong, { color: colors.text }]}>
              {unit.name}
            </Text>
            <ChipRow>
              {index > 0 ? (
                <ActionChip
                  label="Subir"
                  icon="arrow-up"
                  onPress={() => onMoveUnit(unit, -1)}
                />
              ) : null}
              {index < units.length - 1 ? (
                <ActionChip
                  label="Bajar"
                  icon="arrow-down"
                  onPress={() => onMoveUnit(unit, 1)}
                />
              ) : null}
              <ActionChip
                label="Borrar"
                icon="delete-outline"
                onPress={() => onDeleteUnit(unit)}
              />
            </ChipRow>
          </View>
        ))
      )}
      <TextField
        label="Nueva unidad productiva"
        value={unitName}
        onChangeText={(text) => {
          setUnitName(text);
          setUnitError(undefined);
        }}
        example="Ovino y porcino"
        autoCapitalize="sentences"
        returnKeyType="done"
        onSubmitEditing={onAddUnit}
        error={unitError}
      />
      <Button
        label="Añadir unidad productiva"
        icon="plus"
        variant="tonal"
        onPress={onAddUnit}
      />

      <SectionHeader title="Copia de seguridad" />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Copia de seguridad. ${backup?.text ?? "Guardar o restaurar todos los datos"}`}
        onPress={() => router.push("/backup")}
        android_ripple={{ color: colors.ripple }}
        style={[styles.row, { backgroundColor: colors.surfaceContainer }]}
      >
        <MaterialCommunityIcons
          name="backup-restore"
          size={24}
          color={backupIconColor}
        />
        <View style={styles.rowTexts}>
          <Text style={[typography.bodyStrong, { color: colors.text }]}>
            Copia de seguridad
          </Text>
          <Text style={[typography.caption, { color: colors.textMuted }]}>
            Guardar o restaurar todos los datos
          </Text>
          {backup ? (
            <Text
              style={[
                typography.captionStrong,
                {
                  color: backup.level === "ok" ? colors.textMuted : colors.text,
                },
              ]}
            >
              {backup.text}
            </Text>
          ) : null}
        </View>
        <MaterialCommunityIcons
          name="chevron-right"
          size={24}
          color={colors.textMuted}
        />
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.xs },
  unit: { borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    minHeight: 56,
    padding: spacing.md,
    borderRadius: radius.lg,
    overflow: "hidden",
  },
  rowTexts: { flex: 1, gap: spacing.xxs },
});
