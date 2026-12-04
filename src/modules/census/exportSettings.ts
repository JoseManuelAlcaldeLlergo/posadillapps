import { asc, eq, inArray, sql } from 'drizzle-orm';

import type { SyncDatabase } from '@/core/db/types';
import { normalizeName } from '@/core/text';

import type { ExportAnimal } from './censusExport';
import { censusExportSettings, sheep } from './schema';
import type { SheepStatus } from './types';

const SETTINGS_ID = 1;

/** Values of the export that are the same for every animal, as edited on the export screen. */
export type ExportSettings = {
  operatorCode: string | null;
  speciesCode: string;
  speciesId: string;
  breedCode: string;
  identificationType: string;
  defaultBirthDate: string | null;
};

/** Defaults: sheep, and the values of the official files. */
export const DEFAULT_EXPORT_SETTINGS: ExportSettings = {
  operatorCode: null,
  speciesCode: '04',
  speciesId: '3',
  breedCode: '1',
  identificationType: '02',
  defaultBirthDate: null,
};

export function getExportSettings(db: SyncDatabase): ExportSettings {
  const row = db.select().from(censusExportSettings).where(eq(censusExportSettings.id, SETTINGS_ID)).get();
  if (!row) return { ...DEFAULT_EXPORT_SETTINGS };
  return {
    operatorCode: row.operatorCode,
    speciesCode: row.speciesCode,
    speciesId: row.speciesId,
    breedCode: row.breedCode,
    identificationType: row.identificationType,
    defaultBirthDate: row.defaultBirthDate,
  };
}

/** Trims the codes; the operator code goes in capitals and empty becomes null. */
export function normalizeExportSettings(input: ExportSettings): ExportSettings {
  const code = (value: string, fallback: string) => normalizeName(value).replace(/\s/g, '') || fallback;
  return {
    operatorCode: normalizeName(input.operatorCode ?? '').replace(/\s/g, '').toUpperCase() || null,
    speciesCode: code(input.speciesCode, DEFAULT_EXPORT_SETTINGS.speciesCode),
    speciesId: code(input.speciesId, DEFAULT_EXPORT_SETTINGS.speciesId),
    breedCode: code(input.breedCode, DEFAULT_EXPORT_SETTINGS.breedCode),
    identificationType: code(input.identificationType, DEFAULT_EXPORT_SETTINGS.identificationType),
    defaultBirthDate: input.defaultBirthDate,
  };
}

export function saveExportSettings(db: SyncDatabase, input: ExportSettings): ExportSettings {
  const settings = normalizeExportSettings(input);
  db.insert(censusExportSettings)
    .values({ id: SETTINGS_ID, ...settings })
    .onConflictDoUpdate({
      target: censusExportSettings.id,
      set: { ...settings, updatedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))` },
    })
    .run();
  return settings;
}

/** Animals on the farm: active, and optionally those pending review. Removed ones never go. */
export function listExportAnimals(db: SyncDatabase, includePending: boolean): ExportAnimal[] {
  const statuses: SheepStatus[] = includePending ? ['active', 'pending_review'] : ['active'];
  return db
    .select({
      countryCode: sheep.countryCode,
      nationalNumber: sheep.nationalNumber,
      sex: sheep.sex,
      birthDate: sheep.birthDate,
    })
    .from(sheep)
    .where(inArray(sheep.status, statuses))
    .orderBy(asc(sheep.nationalNumber))
    .all();
}
