import fs from 'node:fs';
import path from 'node:path';

import {
  buildCensusExport,
  CENSUS_EXPORT_HEADER,
  censusExportFileName,
  electronicIdHex,
  operatorCodeForCensus,
  unitransferId,
  type CensusExportOptions,
  type ExportAnimal,
} from '../censusExport';

/** A real export of the official census software. */
const OFFICIAL = fs.readFileSync(path.join(__dirname, 'fixtures', '20251102_1911.txt'), 'latin1');

const options: CensusExportOptions = {
  farmCode: 'ES000000000001',
  operatorCode: '000000000T',
  speciesCode: '04',
  speciesId: '3',
  breedCode: '1',
  identificationType: '02',
  defaultBirthDate: '2016-10-27',
  identificationDate: '2025-11-02',
};

const animal = (nationalNumber: string, extra: Partial<ExportAnimal> = {}): ExportAnimal => ({
  countryCode: '724',
  nationalNumber,
  sex: 'female',
  birthDate: null,
  ...extra,
});

describe('electronicIdHex', () => {
  it('encodes the ISO 11784 code as in the official files', () => {
    expect(electronicIdHex('724', '010000562478', '04')).toBe('8200b5025414792e');
    expect(electronicIdHex('724', '010022935095', '04')).toBe('8200b5025569da37');
    expect(electronicIdHex('724', '100010172864', '04')).toBe('8200b517491221c0');
  });

  it('rejects national numbers that do not fit in 38 bits', () => {
    expect(() => electronicIdHex('724', '274877906944', '04')).toThrow(RangeError);
  });
});

describe('operatorCodeForCensus', () => {
  it('pads the operator code to 10 characters, as UNITRANSFER does', () => {
    expect(operatorCodeForCensus('30205842B')).toBe('030205842B');
    expect(operatorCodeForCensus('030205842B')).toBe('030205842B');
  });
});

describe('unitransferId', () => {
  it('prefixes the 15-digit code with the animal flag, the species and zeros', () => {
    expect(unitransferId('724', '010000562478', '04')).toBe('10040000724010000562478');
  });
});

describe('buildCensusExport', () => {
  it('reproduces an official export byte for byte', () => {
    const lines = OFFICIAL.split('\r\n').filter(Boolean);
    expect(lines[0]).toBe(CENSUS_EXPORT_HEADER);
    // Shuffled, to check the rows are sorted by national number.
    const animals = lines
      .slice(1)
      .map((line) => animal(line.split(';')[0]))
      .reverse();
    const result = buildCensusExport(animals, options);
    expect(result.ok && result.text).toBe(OFFICIAL);
    expect(result.ok && result.rows).toBe(431);
  });

  it('uses the birth date and sex of each animal when known', () => {
    const result = buildCensusExport(
      [animal('010000000001', { sex: 'male', birthDate: '2024-03-01' }), animal('010000000002', { sex: 'unknown' })],
      options,
    );
    if (!result.ok) throw new Error('expected ok');
    const [, first, second] = result.text.split('\r\n');
    expect(first.split(';')[4]).toBe('2024-03-01');
    expect(first.split(';')[13]).toBe('01');
    expect(second.split(';')[4]).toBe('2016-10-27');
    expect(second.split(';')[13]).toBe('02');
    expect(result.usedDefaultBirthDate).toBe(1);
    expect(result.unknownSex).toBe(1);
  });

  it('needs a default birth date when some animal has none', () => {
    const result = buildCensusExport([animal('010000000001'), animal('010000000002', { birthDate: '2024-03-01' })], {
      ...options,
      defaultBirthDate: null,
    });
    expect(result).toEqual({ ok: false, problems: [{ kind: 'missingBirthDate', count: 1 }] });
  });

  it('reports national numbers that cannot be encoded', () => {
    const result = buildCensusExport([animal('999999999999')], options);
    expect(result).toEqual({
      ok: false,
      problems: [{ kind: 'nationalNumberTooLarge', codes: ['ES999999999999'] }],
    });
  });

  it('exports only the header when there are no animals', () => {
    expect(buildCensusExport([], options)).toMatchObject({ ok: true, rows: 0, text: `${CENSUS_EXPORT_HEADER}\r\n` });
  });
});

describe('censusExportFileName', () => {
  it('names the file with the date and time, as the official files', () => {
    expect(censusExportFileName(new Date(2025, 10, 2, 19, 11))).toBe('20251102_1911.txt');
  });
});
