import { asc, eq, sql } from 'drizzle-orm';

import type { SyncDatabase } from '../db/types';
import { nameKey, normalizeName } from '../text';
import { farmSettings, productiveUnits, type ProductiveUnit } from './schema';

const SETTINGS_ID = 1;

/** Thrown when a productive unit with the same name already exists. */
export class DuplicateNameError extends Error {
  constructor(name: string) {
    super(`Ya existe "${name}"`);
    this.name = 'DuplicateNameError';
  }
}

/** Data of the farm reused across the app. Every field is optional. */
export type FarmProfile = {
  /** REGA code; records that need it are not created without it. */
  farmCode: string | null;
  name: string | null;
  holderName: string | null;
  /** NIF or CIF of the holder, in capitals. */
  holderTaxId: string | null;
  address: string | null;
  municipality: string | null;
  province: string | null;
};

export const FARM_PROFILE_FIELDS = [
  'farmCode',
  'name',
  'holderName',
  'holderTaxId',
  'address',
  'municipality',
  'province',
] as const satisfies readonly (keyof FarmProfile)[];

export const emptyFarmProfile: FarmProfile = {
  farmCode: null,
  name: null,
  holderName: null,
  holderTaxId: null,
  address: null,
  municipality: null,
  province: null,
};

const touch = { updatedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))` };

/** Trims and collapses spaces; empty text becomes null. The tax id goes in capitals, without spaces. */
export function normalizeFarmProfile(input: Partial<FarmProfile>): FarmProfile {
  const profile = { ...emptyFarmProfile };
  for (const field of FARM_PROFILE_FIELDS) {
    const clean = normalizeName(input[field] ?? '');
    profile[field] = clean || null;
  }
  if (profile.holderTaxId) profile.holderTaxId = profile.holderTaxId.replace(/[\s-]/g, '').toUpperCase();
  return profile;
}

export function getFarmProfile(db: SyncDatabase): FarmProfile {
  const row = db.select().from(farmSettings).where(eq(farmSettings.id, SETTINGS_ID)).get();
  if (!row) return { ...emptyFarmProfile };
  return Object.fromEntries(FARM_PROFILE_FIELDS.map((field) => [field, row[field]])) as FarmProfile;
}

/** Saves the whole profile, normalized. Records keep the farm code they were saved with. */
export function saveFarmProfile(db: SyncDatabase, input: Partial<FarmProfile>): FarmProfile {
  const profile = normalizeFarmProfile(input);
  db.insert(farmSettings)
    .values({ id: SETTINGS_ID, ...profile })
    .onConflictDoUpdate({ target: farmSettings.id, set: { ...profile, ...touch } })
    .run();
  return profile;
}

/** The farm code, or null if it has not been set yet. */
export function getFarmCode(db: SyncDatabase): string | null {
  return getFarmProfile(db).farmCode;
}

/** Saves only the farm code, normalized; an empty code unsets it. */
export function setFarmCode(db: SyncDatabase, code: string): string | null {
  return saveFarmProfile(db, { ...getFarmProfile(db), farmCode: code }).farmCode;
}

/** Productive units in the order chosen by the user. */
export function listProductiveUnits(db: SyncDatabase): ProductiveUnit[] {
  return db
    .select()
    .from(productiveUnits)
    .orderBy(asc(productiveUnits.sortOrder), asc(productiveUnits.id))
    .all();
}

/** Adds a unit at the end of the list. */
export function addProductiveUnit(db: SyncDatabase, name: string): ProductiveUnit {
  const clean = normalizeName(name);
  if (!clean) throw new Error('Name is required');
  const key = nameKey(clean);
  const existing = db.select().from(productiveUnits).where(eq(productiveUnits.nameKey, key)).get();
  if (existing) throw new DuplicateNameError(clean);
  const row: { max: number | null } | undefined = db
    .select({ max: sql<number | null>`max(${productiveUnits.sortOrder})` })
    .from(productiveUnits)
    .get();
  return db
    .insert(productiveUnits)
    .values({ name: clean, nameKey: key, sortOrder: (row?.max ?? -1) + 1 })
    .returning()
    .get();
}

/** Records keep the unit text they were saved with. */
export function deleteProductiveUnit(db: SyncDatabase, id: number): void {
  db.delete(productiveUnits).where(eq(productiveUnits.id, id)).run();
}

/** Swaps the unit with its previous (`-1`) or next (`1`) neighbour. No-op at the ends. */
export function moveProductiveUnit(db: SyncDatabase, id: number, direction: -1 | 1): void {
  db.transaction((tx) => {
    const units = listProductiveUnits(tx);
    const index = units.findIndex((unit) => unit.id === id);
    const other = units[index + direction];
    if (index < 0 || !other) return;
    // Renumber so equal sort orders (e.g. from old data) cannot block the swap.
    const reordered = [...units];
    [reordered[index], reordered[index + direction]] = [other, units[index]];
    reordered.forEach((unit, sortOrder) => {
      tx.update(productiveUnits).set({ sortOrder }).where(eq(productiveUnits.id, unit.id)).run();
    });
  });
}
