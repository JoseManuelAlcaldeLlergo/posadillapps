/**
 * @jest-environment node
 */
import { createTestDb } from '@/core/db/testing/createTestDb';
import type { SyncDatabase } from '@/core/db/types';

import { censusBackup } from '../backup';
import {
  DEFAULT_EXPORT_SETTINGS,
  getExportSettings,
  listExportAnimals,
  saveExportSettings,
} from '../exportSettings';
import { parseMicrochipFile } from '../microchips';
import { findSheepByCode, importReading, removeSheep } from '../repository';

let db: SyncDatabase;
let close: () => void;

beforeEach(() => {
  ({ db, close } = createTestDb());
});

afterEach(() => close());

describe('export settings', () => {
  it('starts with the defaults of the official files', () => {
    expect(getExportSettings(db)).toEqual(DEFAULT_EXPORT_SETTINGS);
  });

  it('saves the settings normalized, with empty codes back to their defaults', () => {
    const saved = saveExportSettings(db, {
      ...DEFAULT_EXPORT_SETTINGS,
      operatorCode: ' 000000000t ',
      breedCode: ' ',
      defaultBirthDate: '2016-10-27',
    });
    expect(saved).toEqual({ ...DEFAULT_EXPORT_SETTINGS, operatorCode: '000000000T', defaultBirthDate: '2016-10-27' });
    expect(getExportSettings(db)).toEqual(saved);
  });

  it('uses the values of the official file by default, also when emptied', () => {
    expect(DEFAULT_EXPORT_SETTINGS).toEqual({
      operatorCode: '030205842B',
      speciesCode: '04',
      speciesId: '3',
      breedCode: '1',
      identificationType: '02',
      defaultBirthDate: '2016-10-27',
    });
    const saved = saveExportSettings(db, { ...DEFAULT_EXPORT_SETTINGS, operatorCode: ' ', defaultBirthDate: null });
    expect(saved).toEqual(DEFAULT_EXPORT_SETTINGS);
  });

  it('travel in the census backup', () => {
    saveExportSettings(db, { ...DEFAULT_EXPORT_SETTINGS, operatorCode: 'TEC1', breedCode: '7' });
    const data = censusBackup.parse(JSON.parse(JSON.stringify(censusBackup.export(db))), 2);
    const other = createTestDb();
    try {
      censusBackup.restore(other.db, data);
      expect(getExportSettings(other.db)).toEqual(getExportSettings(db));
    } finally {
      other.close();
    }
  });
});

describe('listExportAnimals', () => {
  it('exports the animals on the farm, never the removed ones', () => {
    const codes = ['724010000000003', '724010000000001', '724010000000002'];
    importReading(db, { file: parseMicrochipFile(codes.join('\n')), fileName: 'a.txt', date: '2026-11-01' });
    // The second reading misses one, which becomes pending review.
    importReading(db, { file: parseMicrochipFile(codes.slice(0, 2).join('\n')), fileName: 'b.txt', date: '2026-12-01' });
    removeSheep(db, findSheepByCode(db, codes[1])!.id, { date: '2026-12-02', cause: 'sale' });

    expect(listExportAnimals(db, false).map((animal) => animal.nationalNumber)).toEqual(['010000000003']);
    expect(listExportAnimals(db, true).map((animal) => animal.nationalNumber)).toEqual([
      '010000000002',
      '010000000003',
    ]);
  });
});
