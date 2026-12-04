/**
 * @jest-environment node
 */
import { createBackup, parseBackupFile, restoreBackup, serializeBackup } from '@/core/backup/backup';
import { BackupFormatError } from '@/core/backup/types';
import { createTestDb } from '@/core/db/testing/createTestDb';
import { farmBackupParticipant } from '@/core/farm';
import { modules } from '@/modules/registry';

import { censusBackup } from '../backup';
import { parseMicrochipFile } from '../microchips';
import {
  findSheepByCode,
  getSheep,
  importReading,
  listReadings,
  listReadingsOfSheep,
  listSheep,
  updateSheepDetails,
} from '../repository';
import { censusSection } from '../section';

const participants = [farmBackupParticipant, ...modules, censusSection];

describe('censusBackup', () => {
  it('round-trips animals, readings and parents with the other modules', () => {
    const source = createTestDb();
    const target = createTestDb();
    try {
      const codes = ['724010000000001', '724010000000002', '724010000000003'];
      importReading(source.db, { file: parseMicrochipFile(codes.join('\n')), fileName: 'a.txt', date: '2026-11-01' });
      importReading(source.db, { file: parseMicrochipFile(codes[0]), fileName: 'b.txt', date: '2026-12-04' });
      const [dam, , lamb] = codes.map((code) => findSheepByCode(source.db, code)!);
      updateSheepDetails(source.db, lamb.id, {
        sex: 'male',
        breed: 'Merina',
        birthDate: '2026-03-01',
        groupName: null,
        hasGivenBirth: true,
        damId: dam.id,
        sireId: null,
        notes: null,
      });

      const contents = parseBackupFile(serializeBackup(createBackup(source.db, participants)), participants);
      expect(contents.modules.find((m) => m.id === 'census')?.summary).toBe('3 animales, 2 lecturas');
      restoreBackup(target.db, contents, participants);

      expect(listSheep(target.db)).toEqual(listSheep(source.db));
      expect(getSheep(target.db, lamb.id)).toEqual(getSheep(source.db, lamb.id));
      expect(listReadings(target.db)).toEqual(listReadings(source.db));
      expect(listReadingsOfSheep(target.db, dam.id)).toHaveLength(2);
    } finally {
      source.close();
      target.close();
    }
  });

  it('accepts backups made before the census existed', () => {
    expect(censusBackup.parse(undefined, 1)).toEqual({ sheep: [], readings: [], readingSheep: [], exportSettings: null });
  });

  it('reads version 1 files, which had no «ha parido», as not having given birth', () => {
    const { db, close } = createTestDb();
    try {
      importReading(db, { file: parseMicrochipFile('724010000000001'), fileName: 'a.txt', date: '2026-12-04' });
      const data = JSON.parse(JSON.stringify(censusBackup.export(db)));
      delete data.sheep[0].hasGivenBirth;
      expect(censusBackup.parse(data, 1).sheep[0].hasGivenBirth).toBe(false);
    } finally {
      close();
    }
  });

  it('rejects an animal whose mother does not exist', () => {
    const { db, close } = createTestDb();
    try {
      importReading(db, { file: parseMicrochipFile('724010000000001'), fileName: 'a.txt', date: '2026-12-04' });
      const data = censusBackup.export(db);
      data.sheep[0].damId = 99;
      expect(() => censusBackup.parse(JSON.parse(JSON.stringify(data)), 1)).toThrow(BackupFormatError);
    } finally {
      close();
    }
  });

  it('rejects invalid electronic codes', () => {
    const { db, close } = createTestDb();
    try {
      importReading(db, { file: parseMicrochipFile('724010000000001'), fileName: 'a.txt', date: '2026-12-04' });
      const data = censusBackup.export(db);
      data.sheep[0].electronicCode = '72401';
      expect(() => censusBackup.parse(JSON.parse(JSON.stringify(data)), 1)).toThrow(BackupFormatError);
    } finally {
      close();
    }
  });
});
