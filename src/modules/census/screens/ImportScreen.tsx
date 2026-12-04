import { router, Stack } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { todayIso } from '@/core/dates';
import { db } from '@/core/db';
import { formatDate } from '@/core/export/format';
import {
  Button,
  CenteredMessage,
  DateField,
  Notice,
  Screen,
  SectionHeader,
  spacing,
  typography,
  useThemeColors,
} from '@/core/ui';

import { formatVisualCode } from '../codes';
import { SummaryGroup } from '../components/SummaryGroup';
import { countText } from '../format';
import { MicrochipFileError, pickMicrochipFile } from '../importFile';
import { ERROR_REASON_LABELS, parseMicrochipFile, readingDateFromFileName, type MicrochipFile } from '../microchips';
import { totalRead } from '../reconciliation';
import { importReading, previewImport } from '../repository';

type Loaded = {
  fileName: string;
  file: MicrochipFile;
  /** False when the name has no DD-MM-YYYY date and today was used. */
  dateFromName: boolean;
};

type State =
  | { phase: 'picking' }
  | { phase: 'idle'; error?: string }
  | { phase: 'loaded'; loaded: Loaded };

const visual = (codes: { visualCode: string }) => formatVisualCode(codes.visualCode);
const visualOfCode = (electronicCode: string) => formatVisualCode(`ES${electronicCode.slice(3)}`);

export default function ImportScreen() {
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ phase: 'picking' });
  const [date, setDate] = useState<string | null>(todayIso());
  const [saving, setSaving] = useState(false);
  const started = useRef(false);

  const pick = async () => {
    setState({ phase: 'picking' });
    try {
      const picked = await pickMicrochipFile();
      if (!picked) {
        setState({ phase: 'idle' });
        return;
      }
      const fromName = readingDateFromFileName(picked.name);
      setDate(fromName ?? todayIso());
      setState({
        phase: 'loaded',
        loaded: { fileName: picked.name, file: parseMicrochipFile(picked.text), dateFromName: fromName !== null },
      });
    } catch (error) {
      setState({
        phase: 'idle',
        error:
          error instanceof MicrochipFileError
            ? error.message
            : 'No se pudo abrir el fichero. Inténtalo de nuevo.',
      });
    }
  };

  // The FAB says Importar: open the picker straight away.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void pick();
  }, []);

  const loaded = state.phase === 'loaded' ? state.loaded : null;
  // The census cannot change while this screen is open, so the preview is computed once per file.
  const preview = useMemo(() => (loaded ? previewImport(db, loaded.file) : null), [loaded]);

  const confirm = () => {
    if (!loaded || !date) return;
    setSaving(true);
    // Let the spinner show before the transaction blocks the JS thread.
    const run = () => {
      try {
        const { reconciliation } = importReading(db, { file: loaded.file, fileName: loaded.fileName, date });
        Alert.alert(
          'Lectura importada',
          [
            countText(totalRead(reconciliation), 'animal leído', 'animales leídos'),
            countText(reconciliation.added.length, 'alta nueva', 'altas nuevas'),
            countText(reconciliation.notRead.length, 'pendiente de revisar', 'pendientes de revisar'),
          ].join('\n'),
        );
        router.back();
      } catch (error) {
        setSaving(false);
        Alert.alert('No se pudo importar', error instanceof Error ? error.message : String(error));
      }
    };
    // After the next frame is drawn.
    requestAnimationFrame(() => setTimeout(run, 0));
  };

  const title = <Stack.Screen options={{ title: 'Importar lectura' }} />;

  if (state.phase === 'picking') {
    return (
      <Screen>
        {title}
        <CenteredMessage title="Abriendo el fichero…" loading />
      </Screen>
    );
  }

  if (!loaded || !preview) {
    return (
      <Screen scroll>
        {title}
        {state.phase === 'idle' && state.error ? (
          <Notice tone="danger" title="Error al leer el fichero" message={state.error} />
        ) : null}
        <Text style={[typography.body, { color: colors.text }]}>
          Elige el fichero .txt del lector de microchips: un código de 15 cifras por línea. El nombre
          puede llevar la fecha de lectura, como «Microchips 04-12-2026.txt».
        </Text>
        <Button label="Elegir fichero .txt" icon="file-upload-outline" onPress={pick} />
      </Screen>
    );
  }

  const read = totalRead(preview);
  const isTxt = /\.txt$/i.test(loaded.fileName);

  return (
    <Screen
      scroll
      footer={
        <>
          <Button
            label={saving ? 'Importando…' : `Confirmar importación (${read})`}
            icon="check"
            onPress={confirm}
            disabled={read === 0 || !date || saving}
            loading={saving}
          />
          <Button label="Cancelar" variant="text" onPress={() => router.back()} disabled={saving} />
        </>
      }
    >
      {title}

      <View style={styles.file}>
        <Text style={[typography.captionStrong, { color: colors.textMuted }]}>Fichero</Text>
        <Text style={[typography.bodyStrong, { color: colors.text }]}>{loaded.fileName}</Text>
        <Button label="Elegir otro fichero" variant="text" icon="file-upload-outline" onPress={pick} disabled={saving} />
      </View>

      {!isTxt ? (
        <Notice tone="warning" message="El fichero no tiene extensión .txt. Revisa que sea la lectura del lector." />
      ) : null}

      <DateField label="Fecha de lectura" value={date} onChange={setDate} />
      {!loaded.dateFromName ? (
        <Notice
          tone="warning"
          message={`El nombre del fichero no lleva la fecha (DD-MM-AAAA). Se ha puesto la de hoy, ${formatDate(todayIso())}: cámbiala si la lectura es de otro día.`}
        />
      ) : null}

      {read === 0 ? (
        <Notice
          tone="danger"
          title="No hay códigos válidos"
          message="El fichero no tiene ningún código de 15 cifras que empiece por 724. No se puede importar."
        />
      ) : null}

      <SectionHeader title="Resumen" />
      <View style={styles.groups}>
        <SummaryGroup
          icon="check-circle-outline"
          title="Confirmadas"
          description="Ya estaban en el censo: se actualiza su última lectura"
          count={preview.confirmed.length}
          details={preview.confirmed.map((animal) => visual(animal.codes))}
        />
        <SummaryGroup
          icon="plus-circle-outline"
          title="Nuevas"
          description="No estaban en el censo: se dan de alta como activas"
          count={preview.added.length}
          details={preview.added.map(visual)}
        />
        <SummaryGroup
          icon="help-circle-outline"
          title="No leídas"
          description="Están en el censo pero no en el fichero: quedan pendientes de revisar, no se dan de baja"
          count={preview.notRead.length}
          details={preview.notRead.map((animal) => visualOfCode(animal.electronicCode))}
          tone="warning"
        />
        {preview.removedRead.length > 0 ? (
          <SummaryGroup
            icon="alert-outline"
            title="Leídas con baja"
            description="Estaban dadas de baja: siguen de baja; revísalas en su ficha"
            count={preview.removedRead.length}
            details={preview.removedRead.map((animal) => visual(animal.codes))}
            tone="warning"
          />
        ) : null}
        <SummaryGroup
          icon="alert-circle-outline"
          title="Errores"
          description="Líneas que no son un código válido: no se importan"
          count={preview.errors.length}
          details={preview.errors.map(
            (error) => `Línea ${error.line}: «${error.original.trim()}» · ${ERROR_REASON_LABELS[error.reason]}`,
          )}
          tone={preview.errors.length > 0 ? 'danger' : 'muted'}
        />
      </View>

      {preview.duplicateCount > 0 ? (
        <Notice
          message={`${countText(preview.duplicateCount, 'código estaba repetido', 'códigos estaban repetidos')} en el fichero; se cuentan una sola vez.`}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  file: { gap: spacing.xxs, alignItems: 'flex-start' },
  groups: { gap: spacing.sm },
});
