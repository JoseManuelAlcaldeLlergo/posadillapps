/**
 * Microchip codes (ISO 11784/11785): 15 digits, the first 3 the country code
 * (724 = Spain) and the other 12 the national number. Always handled as
 * strings so no digit is lost.
 */

export const SPAIN_COUNTRY_CODE = '724';
export const SPAIN_PREFIX = 'ES';

/** Valid Spanish electronic code. */
export const ELECTRONIC_CODE_PATTERN = /^724\d{12}$/;

export type SheepCodes = {
  electronicCode: string;
  countryCode: string;
  nationalNumber: string;
  /** `ES` + national number, as printed on the ear tag. */
  visualCode: string;
};

/** Parts of a code already checked against `ELECTRONIC_CODE_PATTERN`. */
export function deriveCodes(electronicCode: string): SheepCodes {
  const nationalNumber = electronicCode.slice(3);
  return {
    electronicCode,
    countryCode: electronicCode.slice(0, 3),
    nationalNumber,
    visualCode: `${SPAIN_PREFIX}${nationalNumber}`,
  };
}

/** `ES010022935095` → `ES 0100 2293 5095`, easier to read against the ear tag. */
export function formatVisualCode(visualCode: string): string {
  const prefix = visualCode.slice(0, 2);
  const groups = visualCode.slice(2).match(/.{1,4}/g) ?? [];
  return [prefix, ...groups].join(' ');
}

/**
 * Digits to search for from what the user typed: part of the electronic code
 * (`7240100229`) or of the visual one (`ES 0100 2293`, `2293 5095`). Every
 * visual code digit is also in the electronic code, so one search covers both.
 */
export function searchDigits(query: string): string {
  return query.replace(/\D/g, '');
}
