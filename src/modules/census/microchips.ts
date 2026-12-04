import { deriveCodes, ELECTRONIC_CODE_PATTERN, SPAIN_COUNTRY_CODE, type SheepCodes } from './codes';

/** Why a line is not a valid code. */
export type MicrochipErrorReason = 'characters' | 'length' | 'country';

export type MicrochipLineError = {
  /** 1-based line number in the file, counting empty lines. */
  line: number;
  /** The line as it was, without the line break. */
  original: string;
  reason: MicrochipErrorReason;
};

export type MicrochipFile = {
  /** Distinct valid codes, in the order they were first read. */
  codes: SheepCodes[];
  errors: MicrochipLineError[];
  /** Repeated readings of a valid code already read earlier in the file. */
  duplicateCount: number;
};

export const ERROR_REASON_LABELS: Record<MicrochipErrorReason, string> = {
  characters: 'Contiene caracteres que no son cifras',
  length: 'No tiene 15 cifras',
  country: `No empieza por ${SPAIN_COUNTRY_CODE} (España)`,
};

/**
 * Text of the file. UTF-8 (with or without BOM) when the bytes are valid
 * UTF-8; otherwise Latin-1, which covers ASCII and any single-byte file.
 */
export function decodeMicrochipBytes(bytes: Uint8Array): string {
  const start = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0;
  return decodeUtf8(bytes, start) ?? decodeLatin1(bytes, start);
}

/** Strict UTF-8 decoding; null if the bytes are not valid UTF-8. */
function decodeUtf8(bytes: Uint8Array, start: number): string | null {
  let text = '';
  let i = start;
  while (i < bytes.length) {
    const byte = bytes[i];
    let codePoint: number;
    let extra: number;
    if (byte < 0x80) {
      codePoint = byte;
      extra = 0;
    } else if (byte >= 0xc2 && byte <= 0xdf) {
      codePoint = byte & 0x1f;
      extra = 1;
    } else if (byte >= 0xe0 && byte <= 0xef) {
      codePoint = byte & 0x0f;
      extra = 2;
    } else if (byte >= 0xf0 && byte <= 0xf4) {
      codePoint = byte & 0x07;
      extra = 3;
    } else {
      return null;
    }
    for (let k = 1; k <= extra; k++) {
      const next = bytes[i + k];
      if (next === undefined || (next & 0xc0) !== 0x80) return null;
      codePoint = (codePoint << 6) | (next & 0x3f);
    }
    // Overlong encodings, surrogates and values beyond Unicode are invalid.
    if (
      (extra === 2 && codePoint < 0x800) ||
      (extra === 3 && (codePoint < 0x10000 || codePoint > 0x10ffff)) ||
      (codePoint >= 0xd800 && codePoint <= 0xdfff)
    ) {
      return null;
    }
    text += String.fromCodePoint(codePoint);
    i += extra + 1;
  }
  return text;
}

function decodeLatin1(bytes: Uint8Array, start: number): string {
  let text = '';
  for (let i = start; i < bytes.length; i++) text += String.fromCharCode(bytes[i]);
  return text;
}

/** Removes every space, tab, carriage return and BOM from a line. */
export function normalizeMicrochipLine(line: string): string {
  return line.replace(/[\s﻿]/g, '');
}

function errorReason(code: string): MicrochipErrorReason {
  if (!/^\d+$/.test(code)) return 'characters';
  if (code.length !== 15) return 'length';
  return 'country';
}

/**
 * Reads a microchip reader file: one code per line. Empty lines are skipped,
 * invalid lines are reported with their line number and repeated codes are
 * counted once. Codes stay strings.
 */
export function parseMicrochipFile(text: string): MicrochipFile {
  const codes: SheepCodes[] = [];
  const errors: MicrochipLineError[] = [];
  const seen = new Set<string>();
  let duplicateCount = 0;

  text.split(/\r\n|\n|\r/).forEach((original, index) => {
    const code = normalizeMicrochipLine(original);
    if (!code) return;
    if (!ELECTRONIC_CODE_PATTERN.test(code)) {
      errors.push({ line: index + 1, original, reason: errorReason(code) });
      return;
    }
    if (seen.has(code)) {
      duplicateCount += 1;
      return;
    }
    seen.add(code);
    codes.push(deriveCodes(code));
  });

  return { codes, errors, duplicateCount };
}

/**
 * Reading date from a file name such as `Microchips 04-12-2026.txt`
 * (DD-MM-YYYY), as ISO `YYYY-MM-DD`. Null if there is no valid date.
 */
export function readingDateFromFileName(fileName: string): string | null {
  const match = /(\d{2})-(\d{2})-(\d{4})/.exec(fileName);
  if (!match) return null;
  const [, dd, mm, yyyy] = match;
  const day = Number(dd);
  const month = Number(mm);
  const year = Number(yyyy);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return `${yyyy}-${mm}-${dd}`;
}
