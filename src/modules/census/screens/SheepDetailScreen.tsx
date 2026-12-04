import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { todayIso } from '@/core/dates';
import { db } from '@/core/db';
import { formatDate } from '@/core/export/format';
import {
  Button,
  CenteredMessage,
  Checkbox,
  confirmAsync,
  DateBadge,
  DateField,
  ListItem,
  Notice,
  radius,
  Screen,
  SectionHeader,
  SelectField,
  spacing,
  TextField,
  typography,
  useThemeColors,
} from '@/core/ui';

import { formatVisualCode } from '../codes';
import { countText, STATUS_BADGE_TONES } from '../format';
import { ORIGIN_LABELS, REMOVAL_CAUSE_LABELS, SEX_LABELS, STATUS_LABELS } from '../labels';
import {
  findSheepByCode,
  getSheep,
  listReadingsOfSheep,
  reactivateSheep,
  removeSheep,
  updateSheepDetails,
} from '../repository';
import type { CensusReading, Sheep } from '../schema';
import { REMOVAL_CAUSES, SHEEP_SEXES, type RemovalCause } from '../types';
import { validateSheepForm, type SheepFormErrors, type SheepFormValues } from '../validation';

const SEX_OPTIONS = SHEEP_SEXES.map((value) => ({ value, label: SEX_LABELS[value] }));
const CAUSE_OPTIONS = REMOVAL_CAUSES.map((value) => ({ value, label: REMOVAL_CAUSE_LABELS[value] }));

type Props = { sheepId: number };

function parentCode(parentId: number | null): string {
  if (parentId === null) return '';
  const parent = getSheep(db, parentId);
  return parent ? formatVisualCode(parent.visualCode) : '';
}

function formValues(animal: Sheep): SheepFormValues {
  return {
    sex: animal.sex,
    breed: animal.breed ?? '',
    birthDate: animal.birthDate,
    groupName: animal.groupName ?? '',
    hasGivenBirth: animal.hasGivenBirth,
    damCode: parentCode(animal.damId),
    sireCode: parentCode(animal.sireId),
    notes: animal.notes ?? '',
  };
}

export default function SheepDetailScreen({ sheepId }: Props) {
  const colors = useThemeColors();
  const [animal, setAnimal] = useState<Sheep | undefined>(() => getSheep(db, sheepId));
  const [values, setValues] = useState<SheepFormValues | null>(() => (animal ? formValues(animal) : null));
  const [errors, setErrors] = useState<SheepFormErrors>({});
  const [readings, setReadings] = useState<CensusReading[]>([]);
  const [removing, setRemoving] = useState(false);
  const [removalDate, setRemovalDate] = useState<string | null>(todayIso());
  const [removalCause, setRemovalCause] = useState<RemovalCause | null>(null);

  const reload = useCallback(() => {
    setAnimal(getSheep(db, sheepId));
    setReadings(listReadingsOfSheep(db, sheepId));
  }, [sheepId]);

  useFocusEffect(reload);

  if (!animal || !values) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Animal' }} />
        <CenteredMessage title="Este animal ya no existe" />
      </Screen>
    );
  }

  const change = (changes: Partial<SheepFormValues>) => {
    setValues({ ...values, ...changes });
    const cleared = Object.keys(changes).filter((key) => errors[key as keyof SheepFormValues]);
    if (cleared.length > 0) {
      setErrors({ ...errors, ...Object.fromEntries(cleared.map((key) => [key, undefined])) });
    }
  };

  const onSave = () => {
    const result = validateSheepForm(values, sheepId, (code) => findSheepByCode(db, code), todayIso());
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    try {
      updateSheepDetails(db, sheepId, result.value);
      router.back();
    } catch (error) {
      Alert.alert('No se pudo guardar', error instanceof Error ? error.message : String(error));
    }
  };

  const onReactivate = async () => {
    const confirmed = await confirmAsync({
      title: animal.status === 'removed' ? 'Reactivar animal' : 'Confirmar que sigue en la explotación',
      message:
        animal.status === 'removed'
          ? 'Volverá a estar activa y se borrarán la fecha y la causa de la baja.'
          : 'Volverá a estar activa.',
      confirmLabel: animal.status === 'removed' ? 'Reactivar' : 'Sigue aquí',
    });
    if (!confirmed) return;
    reactivateSheep(db, sheepId);
    reload();
  };

  const onRemove = async () => {
    if (!removalDate || !removalCause) {
      Alert.alert('Faltan datos', 'Indica la fecha y la causa de la baja.');
      return;
    }
    const confirmed = await confirmAsync({
      title: 'Dar de baja',
      message: `${formatVisualCode(animal.visualCode)}: ${REMOVAL_CAUSE_LABELS[removalCause].toLowerCase()} el ${formatDate(removalDate)}.`,
      confirmLabel: 'Dar de baja',
      destructive: true,
    });
    if (!confirmed) return;
    removeSheep(db, sheepId, { date: removalDate, cause: removalCause });
    setRemoving(false);
    reload();
  };

  const statusColor = {
    primary: colors.primary,
    warning: colors.warning,
    neutral: colors.textMuted,
  }[STATUS_BADGE_TONES[animal.status]];

  return (
    <Screen
      scroll
      footer={<Button label="Guardar cambios" icon="content-save-outline" onPress={onSave} />}
    >
      <Stack.Screen options={{ title: formatVisualCode(animal.visualCode) }} />

      <View style={[styles.card, { backgroundColor: colors.surfaceContainer }]}>
        <View style={styles.titleRow}>
          <Text style={[typography.heading, styles.flex, { color: colors.text }]}>
            {formatVisualCode(animal.visualCode)}
          </Text>
          <Text style={[styles.badge, { color: statusColor, borderColor: statusColor }]}>
            {STATUS_LABELS[animal.status]}
          </Text>
        </View>
        <Detail label="Código electrónico" value={animal.electronicCode} />
        <Detail
          label="Alta"
          value={`${formatDate(animal.registeredAt)} · ${ORIGIN_LABELS[animal.registrationOrigin]}`}
        />
        <Detail
          label="Última lectura"
          value={animal.lastReadAt ? formatDate(animal.lastReadAt) : 'Sin lecturas'}
        />
        {animal.status === 'removed' && animal.removedAt && animal.removalCause ? (
          <Detail
            label="Baja"
            value={`${formatDate(animal.removedAt)} · ${REMOVAL_CAUSE_LABELS[animal.removalCause]}`}
          />
        ) : null}
      </View>

      {animal.status === 'pending_review' ? (
        <Notice
          tone="warning"
          title="Pendiente de revisar"
          message="No apareció en la última lectura. Si sigue en la explotación, confírmalo; si no, dala de baja."
          action={{ label: 'Sigue en la explotación', onPress: onReactivate }}
        />
      ) : null}
      {animal.status === 'removed' ? (
        <Notice
          message="Está dada de baja. Si fue un error, puedes reactivarla."
          action={{ label: 'Reactivar', onPress: onReactivate }}
        />
      ) : null}

      <SectionHeader title="Datos" />
      <SelectField label="Sexo" options={SEX_OPTIONS} value={values.sex} onChange={(sex) => change({ sex })} />
      <TextField
        label="Raza"
        optional
        value={values.breed}
        onChangeText={(breed) => change({ breed })}
        example="Merina"
        autoCapitalize="words"
      />
      <DateField
        label="Fecha de nacimiento (opcional)"
        value={values.birthDate}
        onChange={(birthDate) => change({ birthDate })}
        error={errors.birthDate}
        clearable
      />
      <Checkbox
        label="Ha parido"
        checked={values.hasGivenBirth}
        onChange={(hasGivenBirth) => change({ hasGivenBirth })}
      />
      <TextField
        label="Lote o grupo"
        optional
        value={values.groupName}
        onChangeText={(groupName) => change({ groupName })}
        example="Paridera de otoño"
      />
      <TextField
        label="Madre (código)"
        optional
        value={values.damCode}
        onChangeText={(damCode) => change({ damCode })}
        error={errors.damCode}
        placeholder="Código del crotal o electrónico"
        autoCapitalize="characters"
        autoCorrect={false}
      />
      <TextField
        label="Padre (código)"
        optional
        value={values.sireCode}
        onChangeText={(sireCode) => change({ sireCode })}
        error={errors.sireCode}
        placeholder="Código del crotal o electrónico"
        autoCapitalize="characters"
        autoCorrect={false}
      />
      <TextField
        label="Notas"
        optional
        value={values.notes}
        onChangeText={(notes) => change({ notes })}
        multiline
      />

      <SectionHeader title={`Historial de lecturas (${readings.length})`} />
      {readings.length === 0 ? (
        <Text style={[typography.caption, { color: colors.textMuted }]}>
          Todavía no aparece en ninguna lectura.
        </Text>
      ) : (
        <View style={styles.readings}>
          {readings.map((reading) => (
            <ListItem
              key={reading.id}
              leading={<DateBadge date={reading.date} />}
              title={reading.fileName}
              subtitle={countText(reading.totalRead, 'animal leído', 'animales leídos')}
            />
          ))}
        </View>
      )}

      {animal.status !== 'removed' ? (
        <>
          <SectionHeader title="Baja" />
          {removing ? (
            <View style={[styles.card, { backgroundColor: colors.surfaceContainer }]}>
              <DateField label="Fecha de la baja" value={removalDate} onChange={setRemovalDate} />
              <SelectField
                label="Causa"
                options={CAUSE_OPTIONS}
                value={removalCause}
                onChange={setRemovalCause}
                placeholder="Elige la causa"
              />
              <Button label="Confirmar baja" variant="danger" icon="close-circle-outline" onPress={onRemove} />
              <Button label="Cancelar" variant="text" onPress={() => setRemoving(false)} />
            </View>
          ) : (
            <Button
              label="Dar de baja"
              variant="dangerText"
              icon="close-circle-outline"
              onPress={() => setRemoving(true)}
            />
          )}
        </>
      ) : null}
    </Screen>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  const colors = useThemeColors();
  return (
    <View style={styles.detail}>
      <Text style={[typography.caption, { color: colors.textMuted }]}>{label}</Text>
      <Text selectable style={[typography.body, { color: colors.text }]}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  badge: {
    ...typography.label,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
  },
  detail: { gap: spacing.xxs },
  readings: { gap: spacing.sm },
});
