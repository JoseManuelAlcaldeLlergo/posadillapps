/**
 * @jest-environment node
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { deriveCodes, formatVisualCode, searchDigits } from '../codes';
import {
  decodeMicrochipBytes,
  normalizeMicrochipLine,
  parseMicrochipFile,
  readingDateFromFileName,
} from '../microchips';

const FIXTURE_NAME = 'Microchips 04-12-2026.txt';
const fixtureBytes = () => new Uint8Array(readFileSync(path.join(__dirname, 'fixtures', FIXTURE_NAME)));

describe('parseMicrochipFile', () => {
  it('reads the real reader file: 440 valid codes, no duplicates, no errors', () => {
    const result = parseMicrochipFile(decodeMicrochipBytes(fixtureBytes()));
    expect(result.codes).toHaveLength(440);
    expect(result.duplicateCount).toBe(0);
    expect(result.errors).toEqual([]);
    expect(result.codes[0]).toEqual({
      electronicCode: '724240130116215',
      countryCode: '724',
      nationalNumber: '240130116215',
      visualCode: 'ES240130116215',
    });
    expect(result.codes.at(-1)?.electronicCode).toBe('724010002097513');
  });

  it('accepts CRLF, LF and lone CR line breaks', () => {
    const result = parseMicrochipFile('724010022935095\r\n724010022935096\n724010022935097\r724010022935098');
    expect(result.codes.map((code) => code.electronicCode)).toEqual([
      '724010022935095',
      '724010022935096',
      '724010022935097',
      '724010022935098',
    ]);
  });

  it('removes tabs and spaces anywhere in the line', () => {
    const result = parseMicrochipFile('724010022935095\t\r\n  724010022935096  \n\t724 0100 2293 5097\t');
    expect(result.codes.map((code) => code.electronicCode)).toEqual([
      '724010022935095',
      '724010022935096',
      '724010022935097',
    ]);
    expect(result.errors).toEqual([]);
  });

  it('skips empty and blank lines but keeps the file line numbers', () => {
    const result = parseMicrochipFile('\r\n724010022935095\r\n\t \r\n\r\n12345\r\n');
    expect(result.codes).toHaveLength(1);
    expect(result.errors).toEqual([{ line: 5, original: '12345', reason: 'length' }]);
  });

  it('counts repeated codes once and reports how many repeats there were', () => {
    const result = parseMicrochipFile(
      ['724010022935095', '724010022935096', '724010022935095\t', '724010022935095', '724010022935096'].join('\r\n'),
    );
    expect(result.codes.map((code) => code.electronicCode)).toEqual(['724010022935095', '724010022935096']);
    expect(result.duplicateCount).toBe(3);
  });

  it('reports codes with the wrong length', () => {
    const result = parseMicrochipFile('72401002293509\n7240100229350951\n724010022935095');
    expect(result.codes).toHaveLength(1);
    expect(result.errors).toEqual([
      { line: 1, original: '72401002293509', reason: 'length' },
      { line: 2, original: '7240100229350951', reason: 'length' },
    ]);
  });

  it('reports codes from another country', () => {
    const result = parseMicrochipFile('250010022935095\n724010022935095');
    expect(result.errors).toEqual([{ line: 1, original: '250010022935095', reason: 'country' }]);
  });

  it('reports codes with letters, keeping the original line', () => {
    const result = parseMicrochipFile('ES010022935095\t\r\n72401002293509O');
    expect(result.codes).toEqual([]);
    expect(result.errors).toEqual([
      { line: 1, original: 'ES010022935095\t', reason: 'characters' },
      { line: 2, original: '72401002293509O', reason: 'characters' },
    ]);
  });

  it('keeps leading zeros of the national number: codes are never numbers', () => {
    const [code] = parseMicrochipFile('724000000000001').codes;
    expect(code.nationalNumber).toBe('000000000001');
    expect(code.visualCode).toBe('ES000000000001');
  });

  it('returns nothing for an empty or blank file', () => {
    expect(parseMicrochipFile('')).toEqual({ codes: [], errors: [], duplicateCount: 0 });
    expect(parseMicrochipFile('\r\n\t\r\n  \n')).toEqual({ codes: [], errors: [], duplicateCount: 0 });
  });
});

describe('normalizeMicrochipLine', () => {
  it('removes carriage returns, tabs, spaces and BOM', () => {
    expect(normalizeMicrochipLine('﻿ 724010022935095\t\r')).toBe('724010022935095');
  });
});

describe('decodeMicrochipBytes', () => {
  const bytes = (...values: number[]) => new Uint8Array(values);

  it('decodes ASCII', () => {
    expect(decodeMicrochipBytes(bytes(0x37, 0x32, 0x34, 0x0d, 0x0a))).toBe('724\r\n');
  });

  it('decodes UTF-8 and drops the BOM', () => {
    // BOM + "Año"
    expect(decodeMicrochipBytes(bytes(0xef, 0xbb, 0xbf, 0x41, 0xc3, 0xb1, 0x6f))).toBe('Año');
  });

  it('falls back to Latin-1 when the bytes are not valid UTF-8', () => {
    // "Año" in Latin-1
    expect(decodeMicrochipBytes(bytes(0x41, 0xf1, 0x6f))).toBe('Año');
    // Truncated UTF-8 sequence at the end
    expect(decodeMicrochipBytes(bytes(0x41, 0xc3))).toBe('AÃ');
  });

  it('decodes an empty file', () => {
    expect(decodeMicrochipBytes(bytes())).toBe('');
  });
});

describe('readingDateFromFileName', () => {
  it('reads DD-MM-YYYY from the file name', () => {
    expect(readingDateFromFileName(FIXTURE_NAME)).toBe('2026-12-04');
    expect(readingDateFromFileName('lectura_31-01-2025_tarde.TXT')).toBe('2025-01-31');
  });

  it('returns null without a valid date', () => {
    expect(readingDateFromFileName('Microchips.txt')).toBeNull();
    expect(readingDateFromFileName('Microchips 31-02-2026.txt')).toBeNull();
    expect(readingDateFromFileName('Microchips 04-13-2026.txt')).toBeNull();
    expect(readingDateFromFileName('Microchips 2026-12-04.txt')).toBeNull();
  });
});

describe('codes', () => {
  it('derives country, national number and visual code', () => {
    expect(deriveCodes('724010022935095')).toEqual({
      electronicCode: '724010022935095',
      countryCode: '724',
      nationalNumber: '010022935095',
      visualCode: 'ES010022935095',
    });
  });

  it('formats the visual code in groups of four', () => {
    expect(formatVisualCode('ES010022935095')).toBe('ES 0100 2293 5095');
  });

  it('searches by the digits of an electronic or visual code', () => {
    expect(searchDigits('ES 0100 2293')).toBe('01002293');
    expect(searchDigits('7240100229')).toBe('7240100229');
    expect(searchDigits('es')).toBe('');
  });
});
