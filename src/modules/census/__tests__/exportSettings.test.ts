/**
 * @jest-environment node
 */
import fs from 'node:fs';
import path from 'node:path';

import { createTestDb } from '@/core/db/testing/createTestDb';
import type { SyncDatabase } from '@/core/db/types';

import { censusBackup } from '../backup';
import { buildCensusExport, buildUnitransferExport, unitransferFileName } from '../censusExport';
import {
  DEFAULT_EXPORT_SETTINGS,
  getExportSettings,
  listExportAnimals,
  listReadingExportAnimals,
  listSelectedExportAnimals,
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

describe('listReadingExportAnimals', () => {
  it('exports the animals read in the reading, except those removed since', () => {
    const codes = ['724010000000003', '724010000000001', '724010000000002'];
    const first = importReading(db, {
      file: parseMicrochipFile(codes.join('\n')),
      fileName: 'a.txt',
      date: '2026-11-01',
    });
    importReading(db, { file: parseMicrochipFile(codes[0]), fileName: 'b.txt', date: '2026-12-01' });
    removeSheep(db, findSheepByCode(db, codes[1])!.id, { date: '2026-12-02', cause: 'sale' });

    const { animals, removed } = listReadingExportAnimals(db, first.readingId);
    expect(animals.map((animal) => animal.nationalNumber)).toEqual(['010000000002', '010000000003']);
    expect(removed).toBe(1);
  });
});

/**
 * A real recount, from the reader's file to the two files of the official
 * process: the intermediate one for UNITRANSFER and the one UNITRANSFER made
 * from it to upload to the census. Farm and operator codes are made up.
 */
describe('a real recount', () => {
  const fixture = (name: string) => fs.readFileSync(path.join(__dirname, 'fixtures', name), 'latin1');

  it('gives the same files as the official process', () => {
    const { readingId } = importReading(db, {
      file: parseMicrochipFile(fixture('Microchips 04-12-2026.txt')),
      fileName: 'Microchips 04-12-2026.txt',
      date: '2026-12-04',
    });
    const { animals } = listReadingExportAnimals(db, readingId);
    expect(animals).toHaveLength(440);

    const options = {
      ...DEFAULT_EXPORT_SETTINGS,
      farmCode: 'ES000000000001',
      // As typed in UNITRANSFER, without the leading zero.
      operatorCode: '12345678T',
      identificationDate: '2026-12-04',
    };
    const intermediate = buildUnitransferExport(animals, options);
    expect(intermediate.ok && intermediate.text).toBe(fixture('Recensado_04-12-2026_para_unitransfer.txt'));
    expect(unitransferFileName(options.identificationDate)).toBe('Recensado_04-12-2026_para_unitransfer.txt');

    const census = buildCensusExport(animals, options);
    expect(census.ok && census.text).toBe(fixture('20261206_1852.txt'));
  });
});

describe('listSelectedExportAnimals', () => {
  it('exports the selected animals except removed ones, with their latest reading', () => {
    const codes = ['724010000000003', '724010000000001', '724010000000002'];
    importReading(db, { file: parseMicrochipFile(codes.join('\n')), fileName: 'a.txt', date: '2026-11-01' });
    importReading(db, { file: parseMicrochipFile(codes[0]), fileName: 'b.txt', date: '2026-12-01' });
    const id = (code: string) => findSheepByCode(db, code)!.id;
    removeSheep(db, id(codes[2]), { date: '2026-12-02', cause: 'sale' });

    const result = listSelectedExportAnimals(db, [id(codes[0]), id(codes[1]), id(codes[2])]);
    expect(result.animals.map((animal) => animal.nationalNumber)).toEqual(['010000000001', '010000000003']);
    expect(result.removed).toBe(1);
    expect(result.lastReadAt).toBe('2026-12-01');
  });
});
