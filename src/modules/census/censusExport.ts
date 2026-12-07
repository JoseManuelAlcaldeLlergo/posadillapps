import { formatDate } from '@/core/export';

import type { Sheep } from './schema';
import type { SheepSex } from './types';

/**
 * Census export in the format of the official census software: a `.txt`
 * with a header row and one row per animal, fields separated by `;`.
 *
 *   ID;Iden_elec;Pais;NumExplo;FNaci;FId;Espe;Espe_ID;Dupli;Raza;Tipo_Iden;Tec;Cr;Sexo;Cebo
 *   010022935095;8200b5025569da37;0724;ES000000000001;2016-10-27;2025-11-02;04;3;0;1;02;000000000T;;02;0;
 *
 * Data rows end with `;` and the header does not, as in the original files.
 */
export const CENSUS_EXPORT_HEADER =
  'ID;Iden_elec;Pais;NumExplo;FNaci;FId;Espe;Espe_ID;Dupli;Raza;Tipo_Iden;Tec;Cr;Sexo;Cebo';

/** Line break of the files (made on Windows). */
export const CENSUS_EXPORT_EOL = '\r\n';

/** `Sexo` column. Animals of unknown sex go as females, the usual case in the flock. */
export const SEX_CODES: Record<SheepSex, string> = { male: '01', female: '02', unknown: '02' };

/** Largest national number that fits in the 38 bits of ISO 11784. */
const MAX_NATIONAL_ID = 2 ** 38 - 1;

/** What the export needs of each animal. */
export type ExportAnimal = Pick<Sheep, 'countryCode' | 'nationalNumber' | 'sex' | 'birthDate'>;

/** Values that are the same for every row. */
export type CensusExportOptions = {
  /** REGA code of the farm (`NumExplo`). */
  farmCode: string;
  /** `Tec` */
  operatorCode: string;
  /** `Espe`, also encoded in `Iden_elec`. */
  speciesCode: string;
  /** `Espe_ID` */
  speciesId: string;
  /** `Raza` */
  breedCode: string;
  /** `Tipo_Iden` */
  identificationType: string;
  /** ISO date: `FNaci` of animals without a birth date. */
  defaultBirthDate: string | null;
  /** ISO date: `FId`. */
  identificationDate: string;
};

export type CensusExportProblem =
  | { kind: 'missingBirthDate'; count: number }
  | { kind: 'nationalNumberTooLarge'; codes: string[] };

export type CensusExportResult =
  | {
      ok: true;
      text: string;
      rows: number;
      /** Animals that took the default birth date or were exported as females without a known sex. */
      usedDefaultBirthDate: number;
      unknownSex: number;
    }
  | { ok: false; problems: CensusExportProblem[] };

/**
 * `Iden_elec`: the 64-bit ISO 11784 code in hexadecimal. From the most
 * significant bit: animal flag (1), retagging counter (3 bits, 0), user
 * information (5 bits: the species code), reserved (6), data block flag (0),
 * country (10 bits) and national number (38 bits).
 *
 * Computed in two halves so it does not need BigInt: the top 16 bits and the
 * bottom 48, which fit exactly in a JS number.
 */
export function electronicIdHex(countryCode: string, nationalNumber: string, speciesCode: string): string {
  const national = Number(nationalNumber);
  const country = Number(countryCode);
  const species = Number(speciesCode);
  if (!Number.isInteger(national) || national < 0 || national > MAX_NATIONAL_ID) {
    throw new RangeError(`National number out of ISO 11784 range: ${nationalNumber}`);
  }
  if (!Number.isInteger(country) || country < 0 || country > 999) throw new RangeError(`Bad country: ${countryCode}`);
  if (!Number.isInteger(species) || species < 0 || species > 31) throw new RangeError(`Bad species: ${speciesCode}`);
  const high = 0x8000 | (species << 7);
  const low = country * 2 ** 38 + national;
  return high.toString(16).padStart(4, '0') + low.toString(16).padStart(12, '0');
}

export function fitsElectronicId(nationalNumber: string): boolean {
  return Number(nationalNumber) <= MAX_NATIONAL_ID;
}

/** Rows in national number order, as the official files. */
export function buildCensusExport(
  animals: readonly ExportAnimal[],
  options: CensusExportOptions,
): CensusExportResult {
  const problems = birthDateProblems(animals, options.defaultBirthDate);
  const tooLarge = animals.filter((animal) => !fitsElectronicId(animal.nationalNumber));
  if (tooLarge.length > 0) {
    problems.push({
      kind: 'nationalNumberTooLarge',
      codes: tooLarge.map((animal) => `ES${animal.nationalNumber}`),
    });
  }
  if (problems.length > 0) return { ok: false, problems };

  const sorted = [...animals].sort((a, b) => a.nationalNumber.localeCompare(b.nationalNumber));
  const lines = sorted.map((animal) =>
    [
      animal.nationalNumber,
      electronicIdHex(animal.countryCode, animal.nationalNumber, options.speciesCode),
      animal.countryCode.padStart(4, '0'),
      options.farmCode,
      animal.birthDate ?? options.defaultBirthDate,
      options.identificationDate,
      options.speciesCode,
      options.speciesId,
      '0', // Dupli: not a duplicate tag
      options.breedCode,
      options.identificationType,
      operatorCodeForCensus(options.operatorCode),
      '', // Cr
      SEX_CODES[animal.sex],
      '0', // Cebo: not for fattening
      '', // rows end with ';'
    ].join(';'),
  );

  return success(animals, [CENSUS_EXPORT_HEADER, ...lines]);
}

function birthDateProblems(
  animals: readonly ExportAnimal[],
  defaultBirthDate: string | null,
): CensusExportProblem[] {
  const missing = defaultBirthDate ? 0 : animals.filter((animal) => !animal.birthDate).length;
  return missing > 0 ? [{ kind: 'missingBirthDate', count: missing }] : [];
}

function success(animals: readonly ExportAnimal[], lines: string[]): CensusExportResult {
  return {
    ok: true,
    text: lines.join(CENSUS_EXPORT_EOL) + CENSUS_EXPORT_EOL,
    rows: animals.length,
    usedDefaultBirthDate: animals.filter((animal) => !animal.birthDate).length,
    unknownSex: animals.filter((animal) => animal.sex === 'unknown').length,
  };
}

/**
 * `Tec` in the census file: 10 characters, padded with zeros on the left, as
 * UNITRANSFER writes it (it turns `30205842B` into `030205842B`).
 */
export function operatorCodeForCensus(code: string): string {
  return code.padStart(10, '0');
}

// --- Intermediate file for UNITRANSFER ---

/**
 * Intermediate file that UNITRANSFER turns into the census file above: one
 * row per animal, no header, fields separated by `;` and ending with `;`.
 *
 *   10040000724010000562478;;04/12/2026;12345678T;000000000001;0;Merina;Bl Celt;BCr;27/10/2016;H;
 *
 * electronic identifier, (empty), identification date, operator, farm code
 * without `ES`, `0`, breed, device, identification kind, birth date and sex
 * (`H` / `M`). Rows in electronic code order.
 */
export const UNITRANSFER = {
  /** Breed name, which UNITRANSFER turns into `Raza` `1`. */
  breed: 'Merina',
  /** Device and kind of identification, as in the farm's files. */
  device: 'Bl Celt',
  identificationKind: 'BCr',
} as const;

const UNITRANSFER_SEX: Record<SheepSex, string> = { male: 'M', female: 'H', unknown: 'H' };

export type UnitransferOptions = Pick<
  CensusExportOptions,
  'farmCode' | 'operatorCode' | 'speciesCode' | 'defaultBirthDate' | 'identificationDate'
>;

/**
 * Electronic identifier as UNITRANSFER reads it: `1` (animal), the species in
 * 3 digits (`004`), `0000` and the 15-digit code.
 */
export function unitransferId(countryCode: string, nationalNumber: string, speciesCode: string): string {
  return `1${speciesCode.padStart(3, '0')}0000${countryCode.padStart(3, '0')}${nationalNumber}`;
}

export function buildUnitransferExport(
  animals: readonly ExportAnimal[],
  options: UnitransferOptions,
): CensusExportResult {
  const problems = birthDateProblems(animals, options.defaultBirthDate);
  if (problems.length > 0) return { ok: false, problems };

  const code = (animal: ExportAnimal) => animal.countryCode.padStart(3, '0') + animal.nationalNumber;
  const sorted = [...animals].sort((a, b) => code(a).localeCompare(code(b)));
  const lines = sorted.map((animal) =>
    [
      unitransferId(animal.countryCode, animal.nationalNumber, options.speciesCode),
      '',
      formatDate(options.identificationDate, '/'),
      options.operatorCode.replace(/^0+/, ''),
      options.farmCode.replace(/^[A-Z]{2}/i, ''),
      '0',
      UNITRANSFER.breed,
      UNITRANSFER.device,
      UNITRANSFER.identificationKind,
      formatDate(animal.birthDate ?? options.defaultBirthDate ?? '', '/'),
      UNITRANSFER_SEX[animal.sex],
      '', // rows end with ';'
    ].join(';'),
  );
  return success(animals, lines);
}

/** `Recensado_04-12-2026_para_unitransfer.txt`, with the identification date. */
export function unitransferFileName(identificationDate: string): string {
  return `Recensado_${formatDate(identificationDate)}_para_unitransfer.txt`;
}

/** `20251102_1911.txt`: date and time of the export, as the official files. */
export function censusExportFileName(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}.txt`;
}
