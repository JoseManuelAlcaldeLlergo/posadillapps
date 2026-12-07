import { and, asc, eq, inArray, ne, sql } from 'drizzle-orm';

import type { SyncDatabase } from '@/core/db/types';
import { normalizeName } from '@/core/text';

import type { ExportAnimal } from './censusExport';
import { censusExportSettings, censusReadingSheep, sheep } from './schema';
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

/** Defaults: the values of the farm's official census file (`20251102_1911.txt`). */
export const DEFAULT_EXPORT_SETTINGS: ExportSettings = {
  operatorCode: '030205842B',
  speciesCode: '04',
  speciesId: '3',
  breedCode: '1',
  identificationType: '02',
  defaultBirthDate: '2016-10-27',
};

export function getExportSettings(db: SyncDatabase): ExportSettings {
  const row = db.select().from(censusExportSettings).where(eq(censusExportSettings.id, SETTINGS_ID)).get();
  if (!row) return { ...DEFAULT_EXPORT_SETTINGS };
  return {
    operatorCode: row.operatorCode ?? DEFAULT_EXPORT_SETTINGS.operatorCode,
    speciesCode: row.speciesCode,
    speciesId: row.speciesId,
    breedCode: row.breedCode,
    identificationType: row.identificationType,
    defaultBirthDate: row.defaultBirthDate ?? DEFAULT_EXPORT_SETTINGS.defaultBirthDate,
  };
}

/** Trims the codes; the operator code goes in capitals. Empty values go back to their defaults. */
export function normalizeExportSettings(input: ExportSettings): ExportSettings {
  const code = (value: string, fallback: string) => normalizeName(value).replace(/\s/g, '') || fallback;
  return {
    operatorCode: normalizeName(input.operatorCode ?? '').replace(/\s/g, '').toUpperCase() || DEFAULT_EXPORT_SETTINGS.operatorCode,
    speciesCode: code(input.speciesCode, DEFAULT_EXPORT_SETTINGS.speciesCode),
    speciesId: code(input.speciesId, DEFAULT_EXPORT_SETTINGS.speciesId),
    breedCode: code(input.breedCode, DEFAULT_EXPORT_SETTINGS.breedCode),
    identificationType: code(input.identificationType, DEFAULT_EXPORT_SETTINGS.identificationType),
    defaultBirthDate: input.defaultBirthDate ?? DEFAULT_EXPORT_SETTINGS.defaultBirthDate,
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
    .select(exportColumns)
    .from(sheep)
    .where(inArray(sheep.status, statuses))
    .orderBy(asc(sheep.nationalNumber))
    .all();
}

const exportColumns = {
  countryCode: sheep.countryCode,
  nationalNumber: sheep.nationalNumber,
  sex: sheep.sex,
  birthDate: sheep.birthDate,
};

/**
 * Animals read in a reading (the recount that is declared), except those
 * removed since: they are no longer on the farm.
 */
export function listReadingExportAnimals(
  db: SyncDatabase,
  readingId: number,
): { animals: ExportAnimal[]; removed: number } {
  const read = db
    .select({ id: censusReadingSheep.sheepId })
    .from(censusReadingSheep)
    .where(eq(censusReadingSheep.readingId, readingId));
  const animals = db
    .select(exportColumns)
    .from(sheep)
    .where(and(inArray(sheep.id, read), ne(sheep.status, 'removed')))
    .orderBy(asc(sheep.nationalNumber))
    .all();
  const removed = db
    .select({ count: sql<number>`count(*)` })
    .from(sheep)
    .where(and(inArray(sheep.id, read), eq(sheep.status, 'removed')))
    .get();
  return { animals, removed: removed?.count ?? 0 };
}

/**
 * Animals chosen by hand in the list, except the removed ones. `lastReadAt` is
 * the most recent reading among them: the date of the recount they belong to.
 */
export function listSelectedExportAnimals(
  db: SyncDatabase,
  ids: readonly number[],
): { animals: ExportAnimal[]; removed: number; lastReadAt: string | null } {
  const animals: ExportAnimal[] = [];
  let removed = 0;
  let lastReadAt: string | null = null;
  // In batches: SQLite limits the number of parameters of a query.
  for (let i = 0; i < ids.length; i += 500) {
    const rows = db
      .select({ ...exportColumns, status: sheep.status, lastReadAt: sheep.lastReadAt })
      .from(sheep)
      .where(inArray(sheep.id, ids.slice(i, i + 500)))
      .all();
    for (const { status, lastReadAt: readAt, ...animal } of rows) {
      if (status === 'removed') {
        removed += 1;
        continue;
      }
      animals.push(animal);
      if (readAt && (!lastReadAt || readAt > lastReadAt)) lastReadAt = readAt;
    }
  }
  animals.sort((a, b) => a.nationalNumber.localeCompare(b.nationalNumber));
  return { animals, removed, lastReadAt };
}
