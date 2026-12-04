import { asc } from 'drizzle-orm';

import { BackupFormatError, defineModuleBackup, type BackupParticipant } from '../backup/types';
import {
  optionalString,
  requireArray,
  requireInteger,
  requireRecord,
  requireString,
  requireUniqueIds,
} from '../backup/validate';
import type { SyncDatabase } from '../db/types';
import {
  emptyFarmProfile,
  FARM_PROFILE_FIELDS,
  getFarmProfile,
  normalizeFarmProfile,
  type FarmProfile,
} from './repository';
import { farmSettings, productiveUnits, type ProductiveUnit } from './schema';

/** Version 1 had only `farmCode`; version 2 adds the rest of the profile. */
export type FarmBackupData = FarmProfile & {
  productiveUnits: ProductiveUnit[];
};

function parseUnit(value: unknown, path: string): ProductiveUnit {
  const row = requireRecord(value, path);
  return {
    id: requireInteger(row.id, `${path}.id`),
    name: requireString(row.name, `${path}.name`),
    nameKey: requireString(row.nameKey, `${path}.nameKey`),
    sortOrder: requireInteger(row.sortOrder, `${path}.sortOrder`),
    createdAt: requireString(row.createdAt, `${path}.createdAt`),
  };
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

const farmBackup = defineModuleBackup<FarmBackupData>({
  version: 2,

  export: (db: SyncDatabase) => ({
    ...getFarmProfile(db),
    productiveUnits: db.select().from(productiveUnits).orderBy(asc(productiveUnits.id)).all(),
  }),

  parse: (data) => {
    if (data === undefined) return { ...emptyFarmProfile, productiveUnits: [] };
    const root = requireRecord(data, 'farm');
    // Fields missing in version 1 come out as null.
    const profile = normalizeFarmProfile(
      Object.fromEntries(FARM_PROFILE_FIELDS.map((field) => [field, optionalString(root[field], field)])),
    );
    const units = requireArray(root.productiveUnits, 'productiveUnits').map((row, i) =>
      parseUnit(row, `productiveUnits[${i}]`),
    );
    requireUniqueIds(units, 'productiveUnits');
    const keys = new Set<string>();
    units.forEach((unit, i) => {
      if (keys.has(unit.nameKey)) {
        throw new BackupFormatError(`Dato no válido en productiveUnits[${i}].name: está repetida`);
      }
      keys.add(unit.nameKey);
    });
    return { ...profile, productiveUnits: units };
  },

  clear: (tx) => {
    tx.delete(productiveUnits).run();
    tx.delete(farmSettings).run();
  },

  restore: (tx, data) => {
    const profile = normalizeFarmProfile(data);
    if (FARM_PROFILE_FIELDS.some((field) => profile[field] !== null)) {
      tx.insert(farmSettings).values({ id: 1, ...profile }).run();
    }
    if (data.productiveUnits.length > 0) tx.insert(productiveUnits).values(data.productiveUnits).run();
  },

  summary: (data) =>
    [
      ...(data.name ? [data.name] : []),
      data.farmCode ? `código ${data.farmCode}` : 'sin código de explotación',
      plural(data.productiveUnits.length, 'unidad productiva', 'unidades productivas'),
    ].join(', '),
});

/** Farm settings in backups. Goes before the modules, whose records may use them. */
export const farmBackupParticipant: BackupParticipant = {
  id: 'farm',
  title: 'Datos de la explotación',
  backup: farmBackup,
};
