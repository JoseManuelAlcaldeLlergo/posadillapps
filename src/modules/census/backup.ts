import { asc } from 'drizzle-orm';

import { BackupFormatError, defineModuleBackup } from '@/core/backup/types';
import {
  optionalInteger,
  optionalString,
  requireArray,
  requireBoolean,
  requireInteger,
  requireIsoDate,
  requireRecord,
  requireString,
  requireUniqueIds,
} from '@/core/backup/validate';
import type { SyncDatabase } from '@/core/db/types';

import { ELECTRONIC_CODE_PATTERN } from './codes';
import { getExportSettings, saveExportSettings, type ExportSettings } from './exportSettings';
import {
  censusExportSettings,
  censusReadings,
  censusReadingSheep,
  sheep,
  type CensusReading,
  type CensusReadingSheep,
  type Sheep,
} from './schema';
import {
  REGISTRATION_ORIGINS,
  REMOVAL_CAUSES,
  SHEEP_SEXES,
  SHEEP_STATUSES,
} from './types';

export type CensusBackupData = {
  sheep: Sheep[];
  readings: CensusReading[];
  readingSheep: CensusReadingSheep[];
  /** Null when never saved, and in version 1 files. */
  exportSettings: ExportSettings | null;
};

function parseExportSettings(value: unknown): ExportSettings | null {
  if (value === undefined || value === null) return null;
  const row = requireRecord(value, 'exportSettings');
  const text = (key: keyof ExportSettings) => requireString(row[key], `exportSettings.${key}`);
  return {
    operatorCode: optionalString(row.operatorCode, 'exportSettings.operatorCode'),
    speciesCode: text('speciesCode'),
    speciesId: text('speciesId'),
    breedCode: text('breedCode'),
    identificationType: text('identificationType'),
    defaultBirthDate: optionalIsoDate(row.defaultBirthDate, 'exportSettings.defaultBirthDate'),
  };
}

const BATCH_SIZE = 500;

function fail(path: string, expected: string): never {
  throw new BackupFormatError(`Dato no válido en ${path}: se esperaba ${expected}`);
}

function requireOneOf<T extends string>(value: unknown, options: readonly T[], path: string): T {
  if (typeof value !== 'string' || !options.includes(value as T)) fail(path, options.join(' | '));
  return value as T;
}

function optionalOneOf<T extends string>(value: unknown, options: readonly T[], path: string): T | null {
  if (value === null || value === undefined) return null;
  return requireOneOf(value, options, path);
}

function optionalIsoDate(value: unknown, path: string): string | null {
  if (value === null || value === undefined) return null;
  return requireIsoDate(value, path);
}

function parseSheep(value: unknown, path: string): Sheep {
  const row = requireRecord(value, path);
  const electronicCode = requireString(row.electronicCode, `${path}.electronicCode`);
  if (!ELECTRONIC_CODE_PATTERN.test(electronicCode)) fail(`${path}.electronicCode`, 'un código de 15 cifras que empiece por 724');
  return {
    id: requireInteger(row.id, `${path}.id`),
    electronicCode,
    countryCode: requireString(row.countryCode, `${path}.countryCode`),
    nationalNumber: requireString(row.nationalNumber, `${path}.nationalNumber`),
    visualCode: requireString(row.visualCode, `${path}.visualCode`),
    sex: requireOneOf(row.sex, SHEEP_SEXES, `${path}.sex`),
    breed: optionalString(row.breed, `${path}.breed`),
    birthDate: optionalIsoDate(row.birthDate, `${path}.birthDate`),
    groupName: optionalString(row.groupName, `${path}.groupName`),
    // Not in version 1 files.
    hasGivenBirth:
      row.hasGivenBirth === undefined ? false : requireBoolean(row.hasGivenBirth, `${path}.hasGivenBirth`),
    damId: optionalInteger(row.damId, `${path}.damId`),
    sireId: optionalInteger(row.sireId, `${path}.sireId`),
    status: requireOneOf(row.status, SHEEP_STATUSES, `${path}.status`),
    registeredAt: requireIsoDate(row.registeredAt, `${path}.registeredAt`),
    registrationOrigin: requireOneOf(row.registrationOrigin, REGISTRATION_ORIGINS, `${path}.registrationOrigin`),
    removedAt: optionalIsoDate(row.removedAt, `${path}.removedAt`),
    removalCause: optionalOneOf(row.removalCause, REMOVAL_CAUSES, `${path}.removalCause`),
    lastReadAt: optionalIsoDate(row.lastReadAt, `${path}.lastReadAt`),
    notes: optionalString(row.notes, `${path}.notes`),
    createdAt: requireString(row.createdAt, `${path}.createdAt`),
    updatedAt: requireString(row.updatedAt, `${path}.updatedAt`),
  };
}

function parseReading(value: unknown, path: string): CensusReading {
  const row = requireRecord(value, path);
  const count = (key: keyof CensusReading) => requireInteger(row[key], `${path}.${key}`);
  return {
    id: requireInteger(row.id, `${path}.id`),
    date: requireIsoDate(row.date, `${path}.date`),
    fileName: requireString(row.fileName, `${path}.fileName`),
    totalRead: count('totalRead'),
    newCount: count('newCount'),
    confirmedCount: count('confirmedCount'),
    removedReadCount: count('removedReadCount'),
    notReadCount: count('notReadCount'),
    errorCount: count('errorCount'),
    duplicateCount: count('duplicateCount'),
    createdAt: requireString(row.createdAt, `${path}.createdAt`),
  };
}

function parseReadingSheep(value: unknown, path: string): CensusReadingSheep {
  const row = requireRecord(value, path);
  return {
    readingId: requireInteger(row.readingId, `${path}.readingId`),
    sheepId: requireInteger(row.sheepId, `${path}.sheepId`),
  };
}

function insertInBatches<T>(rows: T[], insert: (batch: T[]) => void): void {
  for (let i = 0; i < rows.length; i += BATCH_SIZE) insert(rows.slice(i, i + BATCH_SIZE));
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

export const censusBackup = defineModuleBackup<CensusBackupData>({
  version: 2,

  export: (db: SyncDatabase) => ({
    sheep: db.select().from(sheep).orderBy(asc(sheep.id)).all(),
    readings: db.select().from(censusReadings).orderBy(asc(censusReadings.id)).all(),
    readingSheep: db
      .select()
      .from(censusReadingSheep)
      .orderBy(asc(censusReadingSheep.readingId), asc(censusReadingSheep.sheepId))
      .all(),
    exportSettings: db.select().from(censusExportSettings).get() ? getExportSettings(db) : null,
  }),

  parse: (data) => {
    if (data === undefined) return { sheep: [], readings: [], readingSheep: [], exportSettings: null };
    const root = requireRecord(data, 'census');
    const parsed: CensusBackupData = {
      sheep: requireArray(root.sheep, 'sheep').map((row, i) => parseSheep(row, `sheep[${i}]`)),
      readings: requireArray(root.readings, 'readings').map((row, i) => parseReading(row, `readings[${i}]`)),
      readingSheep: requireArray(root.readingSheep, 'readingSheep').map((row, i) =>
        parseReadingSheep(row, `readingSheep[${i}]`),
      ),
      exportSettings: parseExportSettings(root.exportSettings),
    };
    requireUniqueIds(parsed.sheep, 'sheep');
    requireUniqueIds(parsed.readings, 'readings');

    const codes = new Set<string>();
    parsed.sheep.forEach((animal, i) => {
      if (codes.has(animal.electronicCode)) {
        throw new BackupFormatError(`Dato no válido en sheep[${i}].electronicCode: código repetido`);
      }
      codes.add(animal.electronicCode);
    });
    const sheepIds = new Set(parsed.sheep.map((animal) => animal.id));
    const readingIds = new Set(parsed.readings.map((reading) => reading.id));
    parsed.sheep.forEach((animal, i) => {
      for (const key of ['damId', 'sireId'] as const) {
        const parentId = animal[key];
        if (parentId !== null && !sheepIds.has(parentId)) {
          throw new BackupFormatError(
            `Dato no válido en sheep[${i}].${key}: no existe el animal con id ${parentId}`,
          );
        }
      }
    });
    parsed.readingSheep.forEach((link, i) => {
      if (!readingIds.has(link.readingId) || !sheepIds.has(link.sheepId)) {
        throw new BackupFormatError(`Dato no válido en readingSheep[${i}]: lectura o animal inexistente`);
      }
    });
    return parsed;
  },

  clear: (tx) => {
    tx.delete(censusExportSettings).run();
    tx.delete(censusReadingSheep).run();
    tx.delete(censusReadings).run();
    tx.delete(sheep).run();
  },

  restore: (tx, data) => {
    insertInBatches(data.sheep, (batch) => tx.insert(sheep).values(batch).run());
    insertInBatches(data.readings, (batch) => tx.insert(censusReadings).values(batch).run());
    insertInBatches(data.readingSheep, (batch) => tx.insert(censusReadingSheep).values(batch).run());
    if (data.exportSettings) saveExportSettings(tx, data.exportSettings);
  },

  summary: (data) =>
    [
      plural(data.sheep.length, 'animal', 'animales'),
      plural(data.readings.length, 'lectura', 'lecturas'),
    ].join(', '),
});
