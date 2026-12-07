import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, like, lt, lte, or, sql, type SQL } from 'drizzle-orm';
import type { SQLiteColumn } from 'drizzle-orm/sqlite-core';

import type { SyncDatabase } from '@/core/db/types';

import { searchDigits } from './codes';
import type { MicrochipFile } from './microchips';
import { reconcile, totalRead, type Reconciliation } from './reconciliation';
import {
  censusReadings,
  censusReadingSheep,
  sheep,
  type CensusReading,
  type Sheep,
} from './schema';
import { SHEEP_STATUSES, type RemovalCause, type SheepSex, type SheepStatus } from './types';

export type SheepFilters = {
  /** Part of the electronic or visual code. */
  code?: string | null;
  status?: SheepStatus | null;
  sex?: SheepSex | null;
  /** A breed, or `NO_VALUE` for animals without one. */
  breed?: TextFilter;
  /** A lot or group, or `NO_VALUE` for animals without one. */
  groupName?: TextFilter;
  /** ISO date: animals never read or last read before it. */
  notReadSince?: string | null;
  hasGivenBirth?: boolean | null;
  /** ISO dates, both included; animals without a birth date are left out when either is set. */
  bornFrom?: string | null;
  bornTo?: string | null;
};

/** Filter value for animals with an empty optional text field (breed, group). */
export const NO_VALUE = { none: true } as const;
/** A value of an optional text field, `NO_VALUE`, or null for any. */
export type TextFilter = string | typeof NO_VALUE | null;

function textCondition(column: SQLiteColumn, value: TextFilter | undefined): SQL | undefined {
  if (value === null || value === undefined) return undefined;
  return value === NO_VALUE ? isNull(column) : eq(column, value);
}

/** Values in use for the optional text fields, to offer them as filters. */
export type SheepFilterOptions = {
  breeds: string[];
  groups: string[];
  /** Whether some animal has no breed / no group: then «Sin raza» / «Sin lote» are offered. */
  withoutBreed: boolean;
  withoutGroup: boolean;
};

/** What the list shows of each animal. */
export type SheepListItem = Pick<
  Sheep,
  'id' | 'electronicCode' | 'visualCode' | 'sex' | 'breed' | 'status' | 'lastReadAt'
>;

/** Fields edited on the animal's page; codes and status change elsewhere. */
export type SheepDetailsInput = {
  sex: SheepSex;
  breed: string | null;
  birthDate: string | null;
  groupName: string | null;
  hasGivenBirth: boolean;
  damId: number | null;
  sireId: number | null;
  notes: string | null;
};

export type RemovalInput = {
  /** ISO `YYYY-MM-DD` */
  date: string;
  cause: RemovalCause;
};

const touch = { updatedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))` };

/** Ordered by national number, the order of the ear tags. */
export function listSheep(db: SyncDatabase, filters: SheepFilters = {}): SheepListItem[] {
  const digits = filters.code ? searchDigits(filters.code) : '';
  return db
    .select({
      id: sheep.id,
      electronicCode: sheep.electronicCode,
      visualCode: sheep.visualCode,
      sex: sheep.sex,
      breed: sheep.breed,
      status: sheep.status,
      lastReadAt: sheep.lastReadAt,
    })
    .from(sheep)
    .where(
      and(
        digits ? like(sheep.electronicCode, `%${digits}%`) : undefined,
        filters.status ? eq(sheep.status, filters.status) : undefined,
        filters.sex ? eq(sheep.sex, filters.sex) : undefined,
        textCondition(sheep.breed, filters.breed),
        textCondition(sheep.groupName, filters.groupName),
        filters.notReadSince
          ? or(isNull(sheep.lastReadAt), lt(sheep.lastReadAt, filters.notReadSince))
          : undefined,
        filters.hasGivenBirth === true || filters.hasGivenBirth === false
          ? eq(sheep.hasGivenBirth, filters.hasGivenBirth)
          : undefined,
        filters.bornFrom ? gte(sheep.birthDate, filters.bornFrom) : undefined,
        filters.bornTo ? lte(sheep.birthDate, filters.bornTo) : undefined,
      ),
    )
    .orderBy(asc(sheep.nationalNumber))
    .all();
}

export function listSheepFilterOptions(db: SyncDatabase): SheepFilterOptions {
  const distinct = (column: SQLiteColumn) =>
    db
      .selectDistinct({ value: column })
      .from(sheep)
      .where(isNotNull(column))
      .orderBy(asc(column))
      .all()
      .map((row) => String(row.value));
  const missing = (column: SQLiteColumn) =>
    db.select({ id: sheep.id }).from(sheep).where(isNull(column)).limit(1).get() !== undefined;
  return {
    breeds: distinct(sheep.breed),
    groups: distinct(sheep.groupName),
    withoutBreed: missing(sheep.breed),
    withoutGroup: missing(sheep.groupName),
  };
}

/** Fields changed at once on several animals; those left out do not change. */
export type SheepBulkChanges = Partial<
  Pick<SheepDetailsInput, 'sex' | 'breed' | 'birthDate' | 'groupName' | 'hasGivenBirth'>
>;

/** Applies the same changes to the animals `ids`; returns how many changed. */
export function updateSheepBulk(db: SyncDatabase, ids: readonly number[], changes: SheepBulkChanges): number {
  if (ids.length === 0 || Object.keys(changes).length === 0) return 0;
  let changed = 0;
  db.transaction((tx) => {
    inBatches(ids, (batch) => {
      changed += tx
        .update(sheep)
        .set({ ...changes, ...touch })
        .where(inArray(sheep.id, batch))
        .returning({ id: sheep.id })
        .all().length;
    });
  });
  return changed;
}

/** Number of animals in each status, including those with none. */
export function countByStatus(db: SyncDatabase): Record<SheepStatus, number> {
  const rows = db
    .select({ status: sheep.status, count: sql<number>`count(*)` })
    .from(sheep)
    .groupBy(sheep.status)
    .all();
  const counts = Object.fromEntries(SHEEP_STATUSES.map((status) => [status, 0])) as Record<
    SheepStatus,
    number
  >;
  for (const row of rows) counts[row.status] = row.count;
  return counts;
}

export function getSheep(db: SyncDatabase, id: number): Sheep | undefined {
  return db.select().from(sheep).where(eq(sheep.id, id)).get();
}

/** Animal whose electronic code or national number is exactly the digits typed. */
export function findSheepByCode(db: SyncDatabase, code: string): Sheep | undefined {
  const digits = searchDigits(code);
  if (!digits) return undefined;
  return db
    .select()
    .from(sheep)
    .where(digits.length === 12 ? eq(sheep.nationalNumber, digits) : eq(sheep.electronicCode, digits))
    .get();
}

/** Every animal, keyed by electronic code, as the reconciliation needs them. */
export function listCensusForReconciliation(
  db: SyncDatabase,
): Pick<Sheep, 'id' | 'electronicCode' | 'status' | 'lastReadAt'>[] {
  return db
    .select({
      id: sheep.id,
      electronicCode: sheep.electronicCode,
      status: sheep.status,
      lastReadAt: sheep.lastReadAt,
    })
    .from(sheep)
    .all();
}

export function updateSheepDetails(db: SyncDatabase, id: number, input: SheepDetailsInput): void {
  if (input.damId === id || input.sireId === id) {
    throw new Error('Un animal no puede ser su propia madre o padre');
  }
  db.update(sheep)
    .set({ ...input, ...touch })
    .where(eq(sheep.id, id))
    .run();
}

/** Animals whose sex has not been set, removed ones included. */
export function countUnknownSex(db: SyncDatabase): number {
  const row = db
    .select({ count: sql<number>`count(*)` })
    .from(sheep)
    .where(eq(sheep.sex, 'unknown'))
    .get();
  return row?.count ?? 0;
}

/** Sets every animal of unknown sex as female, the usual case in the flock. Returns how many changed. */
export function markUnknownSexAsFemale(db: SyncDatabase): number {
  return db
    .update(sheep)
    .set({ sex: 'female', ...touch })
    .where(eq(sheep.sex, 'unknown'))
    .returning({ id: sheep.id })
    .all().length;
}

/** Marks the animal as no longer on the farm. */
export function removeSheep(db: SyncDatabase, id: number, removal: RemovalInput): void {
  db.update(sheep)
    .set({ status: 'removed', removedAt: removal.date, removalCause: removal.cause, ...touch })
    .where(eq(sheep.id, id))
    .run();
}

/**
 * Back to active: a pending animal the user found on the farm, or a removal
 * made by mistake. Clears the removal date and cause.
 */
export function reactivateSheep(db: SyncDatabase, id: number): void {
  db.update(sheep)
    .set({ status: 'active', removedAt: null, removalCause: null, ...touch })
    .where(eq(sheep.id, id))
    .run();
}

/** Most recent first. */
export function listReadings(db: SyncDatabase): CensusReading[] {
  return db
    .select()
    .from(censusReadings)
    .orderBy(desc(censusReadings.date), desc(censusReadings.id))
    .all();
}

export function getReading(db: SyncDatabase, id: number): CensusReading | undefined {
  return db.select().from(censusReadings).where(eq(censusReadings.id, id)).get();
}

/** Readings that included the animal, most recent first. */
export function listReadingsOfSheep(db: SyncDatabase, sheepId: number): CensusReading[] {
  const readingIds = db
    .select({ id: censusReadingSheep.readingId })
    .from(censusReadingSheep)
    .where(eq(censusReadingSheep.sheepId, sheepId));
  return db
    .select()
    .from(censusReadings)
    .where(inArray(censusReadings.id, readingIds))
    .orderBy(desc(censusReadings.date), desc(censusReadings.id))
    .all();
}

// --- Import of a reading ---

export type ImportInput = {
  file: MicrochipFile;
  fileName: string;
  /** ISO `YYYY-MM-DD` of the reading. */
  date: string;
};

export type ImportResult = { readingId: number; reconciliation: Reconciliation };

const BATCH_SIZE = 500;

function inBatches<T>(items: readonly T[], run: (batch: T[]) => void): void {
  for (let i = 0; i < items.length; i += BATCH_SIZE) run(items.slice(i, i + BATCH_SIZE));
}

/** What importing `file` would change, without changing anything. */
export function previewImport(db: SyncDatabase, file: MicrochipFile): Reconciliation {
  return reconcile(file, listCensusForReconciliation(db));
}

/**
 * Applies a reading in one transaction: adds new animals, updates the last
 * reading of those read, marks the active ones not read as pending review
 * and records the reading with the codes read. Reconciles again inside the
 * transaction, so the result always matches the data it changed.
 */
export function importReading(db: SyncDatabase, input: ImportInput): ImportResult {
  const { file, fileName, date } = input;
  return db.transaction((tx) => {
    const reconciliation = previewImport(tx, file);

    const reading = tx
      .insert(censusReadings)
      .values({
        date,
        fileName,
        totalRead: totalRead(reconciliation),
        newCount: reconciliation.added.length,
        confirmedCount: reconciliation.confirmed.length,
        removedReadCount: reconciliation.removedRead.length,
        notReadCount: reconciliation.notRead.length,
        errorCount: reconciliation.errors.length,
        duplicateCount: reconciliation.duplicateCount,
      })
      .returning({ id: censusReadings.id })
      .get();

    const readIds: number[] = [];

    inBatches(reconciliation.added, (batch) => {
      const inserted = tx
        .insert(sheep)
        .values(
          batch.map((codes) => ({
            ...codes,
            status: 'active' as const,
            registeredAt: date,
            registrationOrigin: 'import' as const,
            lastReadAt: date,
          })),
        )
        .returning({ id: sheep.id })
        .all();
      readIds.push(...inserted.map((row) => row.id));
    });

    // Never moves the last reading back when importing an older file.
    const lastReadAt = sql`case when ${sheep.lastReadAt} is null or ${sheep.lastReadAt} < ${date} then ${date} else ${sheep.lastReadAt} end`;

    inBatches(reconciliation.confirmed.map((animal) => animal.id), (ids) => {
      tx.update(sheep)
        .set({ status: 'active', lastReadAt, ...touch })
        .where(inArray(sheep.id, ids))
        .run();
      readIds.push(...ids);
    });

    inBatches(reconciliation.removedRead.map((animal) => animal.id), (ids) => {
      tx.update(sheep).set({ lastReadAt, ...touch }).where(inArray(sheep.id, ids)).run();
      readIds.push(...ids);
    });

    inBatches(reconciliation.notRead.map((animal) => animal.id), (ids) => {
      tx.update(sheep)
        .set({ status: 'pending_review', ...touch })
        .where(and(inArray(sheep.id, ids), eq(sheep.status, 'active')))
        .run();
    });

    inBatches(readIds, (ids) => {
      tx.insert(censusReadingSheep)
        .values(ids.map((sheepId) => ({ readingId: reading.id, sheepId })))
        .run();
    });

    return { readingId: reading.id, reconciliation };
  });
}

/** Electronic codes read in a reading, in national number order. */
export function listCodesOfReading(db: SyncDatabase, readingId: number): SheepListItem[] {
  const sheepIds = db
    .select({ id: censusReadingSheep.sheepId })
    .from(censusReadingSheep)
    .where(eq(censusReadingSheep.readingId, readingId));
  return db
    .select({
      id: sheep.id,
      electronicCode: sheep.electronicCode,
      visualCode: sheep.visualCode,
      sex: sheep.sex,
      breed: sheep.breed,
      status: sheep.status,
      lastReadAt: sheep.lastReadAt,
    })
    .from(sheep)
    .where(inArray(sheep.id, sheepIds))
    .orderBy(asc(sheep.nationalNumber))
    .all();
}
