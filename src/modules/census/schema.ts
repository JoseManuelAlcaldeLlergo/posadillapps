import { sql } from 'drizzle-orm';
import {
  type AnySQLiteColumn,
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core';

import { REGISTRATION_ORIGINS, REMOVAL_CAUSES, SHEEP_SEXES, SHEEP_STATUSES } from './types';

const now = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

/**
 * One animal of the flock, identified by its electronic code (ISO 11784/11785).
 * Animals are never deleted when they leave the farm: they are marked
 * `removed` with a date and cause.
 *
 * Future events (health treatments, matings, lambings, movement permits) go in
 * their own tables with a `sheep_id` foreign key to this table; registration
 * and removal fields are what a movements table would fill in.
 */
export const sheep = sqliteTable(
  'sheep',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    /** 15 digits, e.g. `724010022935095`. Always text, never a number. */
    electronicCode: text('electronic_code').notNull().unique(),
    /** First 3 digits, e.g. `724` (Spain). */
    countryCode: text('country_code').notNull(),
    /** Last 12 digits. */
    nationalNumber: text('national_number').notNull(),
    /** Code printed on the ear tag: `ES` + national number, without spaces. */
    visualCode: text('visual_code').notNull(),
    sex: text('sex', { enum: SHEEP_SEXES }).notNull().default('unknown'),
    breed: text('breed'),
    /** ISO `YYYY-MM-DD` */
    birthDate: text('birth_date'),
    groupName: text('group_name'),
    /** Has given birth at least once. Set by hand for now; births will set it in the future. */
    hasGivenBirth: integer('has_given_birth', { mode: 'boolean' }).notNull().default(false),
    damId: integer('dam_id').references((): AnySQLiteColumn => sheep.id, { onDelete: 'set null' }),
    sireId: integer('sire_id').references((): AnySQLiteColumn => sheep.id, { onDelete: 'set null' }),
    status: text('status', { enum: SHEEP_STATUSES }).notNull().default('active'),
    /** ISO `YYYY-MM-DD` */
    registeredAt: text('registered_at').notNull(),
    registrationOrigin: text('registration_origin', { enum: REGISTRATION_ORIGINS }).notNull(),
    /** ISO `YYYY-MM-DD`; set only when `status` is `removed`. */
    removedAt: text('removed_at'),
    removalCause: text('removal_cause', { enum: REMOVAL_CAUSES }),
    /** ISO `YYYY-MM-DD` of the most recent reading that included it. */
    lastReadAt: text('last_read_at'),
    notes: text('notes'),
    createdAt: text('created_at').notNull().default(now),
    updatedAt: text('updated_at').notNull().default(now),
  },
  (table) => [index('sheep_status_idx').on(table.status)],
);

/** A reading of the flock with the microchip reader, imported from its .txt file. */
export const censusReadings = sqliteTable(
  'census_readings',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    /** ISO `YYYY-MM-DD` of the reading (from the file name or typed). */
    date: text('date').notNull(),
    fileName: text('file_name').notNull(),
    /** Distinct valid codes in the file. */
    totalRead: integer('total_read').notNull(),
    newCount: integer('new_count').notNull(),
    confirmedCount: integer('confirmed_count').notNull(),
    /** Removed animals that were read again; they stay removed. */
    removedReadCount: integer('removed_read_count').notNull(),
    notReadCount: integer('not_read_count').notNull(),
    errorCount: integer('error_count').notNull(),
    duplicateCount: integer('duplicate_count').notNull(),
    createdAt: text('created_at').notNull().default(now),
  },
  (table) => [index('census_readings_date_idx').on(table.date)],
);

/** Codes read in each reading, as the animals they belong to. */
export const censusReadingSheep = sqliteTable(
  'census_reading_sheep',
  {
    readingId: integer('reading_id')
      .notNull()
      .references(() => censusReadings.id, { onDelete: 'cascade' }),
    sheepId: integer('sheep_id')
      .notNull()
      .references(() => sheep.id, { onDelete: 'cascade' }),
  },
  (table) => [
    primaryKey({ columns: [table.readingId, table.sheepId] }),
    index('census_reading_sheep_sheep_idx').on(table.sheepId),
  ],
);

/**
 * Values of the census export file (the format of the official census
 * software) that are the same for every animal. A single row with `id = 1`.
 */
export const censusExportSettings = sqliteTable(
  'census_export_settings',
  {
    id: integer('id').primaryKey(),
    /** `Tec` column: code of the identification operator. */
    operatorCode: text('operator_code'),
    /** `Espe` column: species code, also encoded in `Iden_elec`. `04` is sheep. */
    speciesCode: text('species_code').notNull().default('04'),
    /** `Espe_ID` column. */
    speciesId: text('species_id').notNull().default('3'),
    /** `Raza` column, for every animal. */
    breedCode: text('breed_code').notNull().default('1'),
    /** `Tipo_Iden` column. */
    identificationType: text('identification_type').notNull().default('02'),
    /** ISO `YYYY-MM-DD`: `FNaci` for animals without a birth date. */
    defaultBirthDate: text('default_birth_date'),
    updatedAt: text('updated_at').notNull().default(now),
  },
  (table) => [check('census_export_settings_single_row', sql`${table.id} = 1`)],
);

export type Sheep = typeof sheep.$inferSelect;
export type CensusReading = typeof censusReadings.$inferSelect;
export type CensusReadingSheep = typeof censusReadingSheep.$inferSelect;
export type CensusExportSettings = typeof censusExportSettings.$inferSelect;
