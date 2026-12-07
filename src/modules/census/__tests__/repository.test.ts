/**
 * @jest-environment node
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { createTestDb } from '@/core/db/testing/createTestDb';

import { decodeMicrochipBytes, parseMicrochipFile } from '../microchips';
import {
  countByStatus,
  findSheepByCode,
  getSheep,
  importReading,
  listCodesOfReading,
  listReadings,
  listReadingsOfSheep,
  countUnknownSex,
  listSheep,
  markUnknownSexAsFemale,
  listSheepFilterOptions,
  NO_VALUE,
  previewImport,
  reactivateSheep,
  removeSheep,
  updateSheepBulk,
  updateSheepDetails,
} from '../repository';

const FIXTURE_NAME = 'Microchips 04-12-2026.txt';
const fixtureFile = () =>
  parseMicrochipFile(decodeMicrochipBytes(new Uint8Array(readFileSync(path.join(__dirname, 'fixtures', FIXTURE_NAME)))));

const A = '724010000000001';
const B = '724010000000002';
const C = '724010000000003';

let db: ReturnType<typeof createTestDb>['db'];
let close: () => void;

beforeEach(() => {
  ({ db, close } = createTestDb());
});
afterEach(() => close());

function importCodes(codes: string[], date: string, fileName = `Microchips ${date}.txt`) {
  return importReading(db, { file: parseMicrochipFile(codes.join('\r\n')), fileName, date });
}

describe('importReading with the real file', () => {
  it('creates 440 active animals in an empty census', () => {
    const { reconciliation } = importReading(db, { file: fixtureFile(), fileName: FIXTURE_NAME, date: '2026-12-04' });
    expect(reconciliation.added).toHaveLength(440);
    expect(countByStatus(db)).toEqual({ active: 440, pending_review: 0, removed: 0 });

    const animal = findSheepByCode(db, '724010022935095');
    expect(animal).toMatchObject({
      countryCode: '724',
      nationalNumber: '010022935095',
      visualCode: 'ES010022935095',
      status: 'active',
      registeredAt: '2026-12-04',
      registrationOrigin: 'import',
      lastReadAt: '2026-12-04',
    });

    expect(listReadings(db)).toEqual([
      expect.objectContaining({
        date: '2026-12-04',
        fileName: FIXTURE_NAME,
        totalRead: 440,
        newCount: 440,
        confirmedCount: 0,
        notReadCount: 0,
        errorCount: 0,
        duplicateCount: 0,
      }),
    ]);
  });

  it('confirms every animal when the same file is imported again, without duplicates', () => {
    importReading(db, { file: fixtureFile(), fileName: FIXTURE_NAME, date: '2026-12-04' });
    const preview = previewImport(db, fixtureFile());
    expect(preview.confirmed).toHaveLength(440);
    expect(preview.added).toHaveLength(0);

    const { readingId } = importReading(db, { file: fixtureFile(), fileName: FIXTURE_NAME, date: '2026-12-04' });
    expect(listSheep(db)).toHaveLength(440);
    expect(listCodesOfReading(db, readingId)).toHaveLength(440);
    expect(listReadings(db)[0]).toMatchObject({ newCount: 0, confirmedCount: 440 });
  });
});

describe('importReading', () => {
  it('marks active animals not read as pending review and brings them back when read again', () => {
    importCodes([A, B, C], '2026-11-01');
    const { reconciliation } = importCodes([A, B], '2026-12-04');
    expect(reconciliation.notRead.map((row) => row.electronicCode)).toEqual([C]);
    expect(findSheepByCode(db, C)?.status).toBe('pending_review');
    expect(findSheepByCode(db, C)?.lastReadAt).toBe('2026-11-01');
    expect(findSheepByCode(db, A)?.lastReadAt).toBe('2026-12-04');

    importCodes([A, B, C], '2026-12-10');
    expect(findSheepByCode(db, C)?.status).toBe('active');
  });

  it('updates the last reading of removed animals but keeps them removed', () => {
    importCodes([A, B], '2026-11-01');
    const b = findSheepByCode(db, B)!;
    removeSheep(db, b.id, { date: '2026-11-15', cause: 'sale' });

    const { reconciliation } = importCodes([A, B], '2026-12-04');
    expect(reconciliation.removedRead.map((row) => row.id)).toEqual([b.id]);
    expect(getSheep(db, b.id)).toMatchObject({
      status: 'removed',
      removalCause: 'sale',
      lastReadAt: '2026-12-04',
    });
    expect(listReadings(db)[0]).toMatchObject({ removedReadCount: 1, notReadCount: 0 });
  });

  it('never moves the last reading back when an older file is imported', () => {
    importCodes([A], '2026-12-04');
    importCodes([A], '2026-10-01');
    expect(findSheepByCode(db, A)?.lastReadAt).toBe('2026-12-04');
  });

  it('records errors and duplicates of the file in the reading', () => {
    importCodes([A, A, 'ES123', '724'], '2026-12-04');
    expect(listReadings(db)[0]).toMatchObject({ totalRead: 1, errorCount: 2, duplicateCount: 1 });
  });

  it('keeps the history of readings of each animal, most recent first', () => {
    importCodes([A, B], '2026-11-01', 'primera.txt');
    importCodes([A], '2026-12-04', 'segunda.txt');
    const a = findSheepByCode(db, A)!;
    const b = findSheepByCode(db, B)!;
    expect(listReadingsOfSheep(db, a.id).map((row) => row.fileName)).toEqual(['segunda.txt', 'primera.txt']);
    expect(listReadingsOfSheep(db, b.id).map((row) => row.fileName)).toEqual(['primera.txt']);
  });
});

describe('listSheep', () => {
  beforeEach(() => {
    importCodes(['724010022935095', '724010022935096', '724240130116215'], '2026-12-04');
  });

  it('finds animals by part of the electronic code', () => {
    expect(listSheep(db, { code: '72424' }).map((row) => row.electronicCode)).toEqual(['724240130116215']);
  });

  it('finds animals by part of the visual code, with or without spaces', () => {
    expect(listSheep(db, { code: 'ES 0100 2293 5095' }).map((row) => row.electronicCode)).toEqual([
      '724010022935095',
    ]);
    expect(listSheep(db, { code: '2293509' })).toHaveLength(2);
  });

  it('filters by status', () => {
    const first = findSheepByCode(db, '724010022935095')!;
    removeSheep(db, first.id, { date: '2026-12-05', cause: 'death' });
    expect(listSheep(db, { status: 'removed' }).map((row) => row.id)).toEqual([first.id]);
    expect(listSheep(db, { status: 'active' })).toHaveLength(2);
    expect(countByStatus(db)).toEqual({ active: 2, pending_review: 0, removed: 1 });
  });

  it('filters by sex, breed and group, including animals without them', () => {
    const [a, b] = ['724010022935095', '724010022935096'].map((code) => findSheepByCode(db, code)!);
    const details = { birthDate: null, hasGivenBirth: false, damId: null, sireId: null, notes: null };
    updateSheepDetails(db, a.id, { ...details, sex: 'female', breed: 'Merina', groupName: 'Lote 1' });
    updateSheepDetails(db, b.id, { ...details, sex: 'male', breed: 'Merina', groupName: null });

    expect(listSheep(db, { sex: 'female' }).map((row) => row.id)).toEqual([a.id]);
    expect(listSheep(db, { sex: 'unknown' })).toHaveLength(1);
    expect(listSheep(db, { breed: 'Merina' })).toHaveLength(2);
    expect(listSheep(db, { breed: NO_VALUE })).toHaveLength(1);
    expect(listSheep(db, { groupName: 'Lote 1' }).map((row) => row.id)).toEqual([a.id]);
    expect(listSheep(db, { groupName: NO_VALUE })).toHaveLength(2);
    expect(listSheep(db, { sex: 'male', groupName: NO_VALUE }).map((row) => row.id)).toEqual([b.id]);
    expect(listSheepFilterOptions(db)).toEqual({
      breeds: ['Merina'],
      groups: ['Lote 1'],
      withoutBreed: true,
      withoutGroup: true,
    });
  });

  it('filters animals not read since a date', () => {
    importCodes(['724010022935095'], '2027-03-01');
    expect(listSheep(db, { notReadSince: '2027-02-01' }).map((row) => row.electronicCode)).toEqual([
      '724010022935096',
      '724240130116215',
    ]);
    expect(listSheep(db, { notReadSince: '2026-12-04' })).toHaveLength(0);
  });

  it('orders by national number', () => {
    expect(listSheep(db).map((row) => row.electronicCode)).toEqual([
      '724010022935095',
      '724010022935096',
      '724240130116215',
    ]);
  });
});

describe('markUnknownSexAsFemale', () => {
  it('sets as female only the animals of unknown sex, removed ones too', () => {
    importCodes([A, B, C], '2026-12-04');
    const [a, b, c] = [A, B, C].map((code) => findSheepByCode(db, code)!);
    const details = { breed: null, birthDate: null, groupName: null, hasGivenBirth: false, damId: null, sireId: null, notes: null };
    updateSheepDetails(db, a.id, { ...details, sex: 'male' });
    removeSheep(db, c.id, { date: '2026-12-05', cause: 'sale' });

    expect(countUnknownSex(db)).toBe(2);
    expect(markUnknownSexAsFemale(db)).toBe(2);
    expect([a, b, c].map((animal) => getSheep(db, animal.id)?.sex)).toEqual(['male', 'female', 'female']);
    expect(countUnknownSex(db)).toBe(0);
  });
});

describe('editing animals', () => {
  it('updates the details and links the parents', () => {
    importCodes([A, B, C], '2026-12-04');
    const [a, b, c] = [A, B, C].map((code) => findSheepByCode(db, code)!);
    updateSheepDetails(db, c.id, {
      sex: 'female',
      breed: 'Merina',
      birthDate: '2025-02-10',
      groupName: 'Lote 1',
      hasGivenBirth: true,
      damId: a.id,
      sireId: b.id,
      notes: 'Cojea',
    });
    expect(getSheep(db, c.id)).toMatchObject({
      sex: 'female',
      breed: 'Merina',
      hasGivenBirth: true,
      damId: a.id,
      sireId: b.id,
    });
    // Animals start as not having given birth.
    expect(getSheep(db, a.id)?.hasGivenBirth).toBe(false);
  });

  it('does not let an animal be its own parent', () => {
    importCodes([A], '2026-12-04');
    const a = findSheepByCode(db, A)!;
    expect(() =>
      updateSheepDetails(db, a.id, {
        sex: 'female',
        breed: null,
        birthDate: null,
        groupName: null,
        hasGivenBirth: false,
        damId: a.id,
        sireId: null,
        notes: null,
      }),
    ).toThrow();
  });

  it('removes and reactivates, clearing the removal', () => {
    importCodes([A], '2026-12-04');
    const a = findSheepByCode(db, A)!;
    removeSheep(db, a.id, { date: '2026-12-05', cause: 'missing' });
    expect(getSheep(db, a.id)).toMatchObject({ status: 'removed', removedAt: '2026-12-05', removalCause: 'missing' });
    reactivateSheep(db, a.id);
    expect(getSheep(db, a.id)).toMatchObject({ status: 'active', removedAt: null, removalCause: null });
  });

  it('finds an animal by its national number or the visual code', () => {
    importCodes([A], '2026-12-04');
    expect(findSheepByCode(db, '010000000001')?.electronicCode).toBe(A);
    expect(findSheepByCode(db, 'ES 0100 0000 0001')?.electronicCode).toBe(A);
    expect(findSheepByCode(db, '0100')).toBeUndefined();
  });
});

describe('filters by birth', () => {
  it('filters by having given birth and by a birth date range', () => {
    importCodes([A, B, C], '2026-12-04');
    const id = (code: string) => findSheepByCode(db, code)!.id;
    updateSheepBulk(db, [id(A)], { hasGivenBirth: true, birthDate: '2019-03-10' });
    updateSheepBulk(db, [id(B)], { birthDate: '2022-06-01' });
    const codes = (filters: Parameters<typeof listSheep>[1]) =>
      listSheep(db, filters).map((animal) => animal.electronicCode);

    expect(codes({ hasGivenBirth: true })).toEqual([A]);
    expect(codes({ hasGivenBirth: false })).toEqual([B, C]);
    // Both ends included; without a birth date (C) they never match.
    expect(codes({ bornFrom: '2019-03-10', bornTo: '2022-06-01' })).toEqual([A, B]);
    expect(codes({ bornFrom: '2020-01-01' })).toEqual([B]);
    expect(codes({ bornTo: '2019-12-31' })).toEqual([A]);
  });
});

describe('updateSheepBulk', () => {
  it('changes only the given fields of the given animals', () => {
    importCodes([A, B, C], '2026-12-04');
    const a = findSheepByCode(db, A)!;
    updateSheepDetails(db, a.id, {
      sex: 'male',
      breed: null,
      birthDate: '2020-01-01',
      groupName: 'Lote 1',
      hasGivenBirth: false,
      damId: null,
      sireId: null,
      notes: 'Cojea',
    });
    const ids = [a.id, findSheepByCode(db, B)!.id];

    expect(updateSheepBulk(db, ids, { breed: 'Merina' })).toBe(2);

    expect(getSheep(db, a.id)).toMatchObject({
      breed: 'Merina',
      sex: 'male',
      birthDate: '2020-01-01',
      groupName: 'Lote 1',
      notes: 'Cojea',
    });
    expect(findSheepByCode(db, B)!.breed).toBe('Merina');
    expect(findSheepByCode(db, C)!.breed).toBeNull();
  });

  it('does nothing without animals or changes', () => {
    importCodes([A], '2026-12-04');
    const id = findSheepByCode(db, A)!.id;
    expect(updateSheepBulk(db, [], { breed: 'Merina' })).toBe(0);
    expect(updateSheepBulk(db, [id], {})).toBe(0);
  });

  it('changes the whole real flock at once', () => {
    importReading(db, { file: fixtureFile(), fileName: FIXTURE_NAME, date: '2026-12-04' });
    const ids = listSheep(db).map((animal) => animal.id);
    expect(updateSheepBulk(db, ids, { breed: 'Merina' })).toBe(440);
    expect(listSheep(db, { breed: 'Merina' })).toHaveLength(440);
  });
});
