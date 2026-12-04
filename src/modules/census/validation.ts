import { normalizeName } from '@/core/text';

import type { SheepDetailsInput } from './repository';
import type { SheepSex } from './types';

/** Values of the animal's form, as typed. */
export type SheepFormValues = {
  sex: SheepSex;
  breed: string;
  birthDate: string | null;
  groupName: string;
  hasGivenBirth: boolean;
  /** Code of the mother or father as typed: electronic, national or visual. */
  damCode: string;
  sireCode: string;
  notes: string;
};

export type SheepFormErrors = Partial<Record<keyof SheepFormValues, string>>;

export type SheepFormResult =
  | { ok: true; value: SheepDetailsInput }
  | { ok: false; errors: SheepFormErrors };

/** Finds an animal of the census by a typed code. */
export type FindByCode = (code: string) => { id: number } | undefined;

function optionalText(text: string): string | null {
  const clean = normalizeName(text);
  return clean || null;
}

/**
 * Checks the form of the animal `sheepId`. Parents are typed as codes and
 * must be other animals of the census.
 */
export function validateSheepForm(
  values: SheepFormValues,
  sheepId: number,
  findByCode: FindByCode,
  today: string,
): SheepFormResult {
  const errors: SheepFormErrors = {};

  const parent = (field: 'damCode' | 'sireCode', selfMessage: string): number | null => {
    if (!values[field].trim()) return null;
    const found = findByCode(values[field]);
    if (!found) {
      errors[field] = 'No hay ningún animal con ese código en el censo';
      return null;
    }
    if (found.id === sheepId) {
      errors[field] = selfMessage;
      return null;
    }
    return found.id;
  };

  const damId = parent('damCode', 'Un animal no puede ser su propia madre');
  const sireId = parent('sireCode', 'Un animal no puede ser su propio padre');
  if (damId !== null && damId === sireId) {
    errors.sireCode = 'La madre y el padre no pueden ser el mismo animal';
  }
  if (values.birthDate && values.birthDate > today) {
    errors.birthDate = 'La fecha de nacimiento no puede ser futura';
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      sex: values.sex,
      breed: optionalText(values.breed),
      birthDate: values.birthDate,
      groupName: optionalText(values.groupName),
      hasGivenBirth: values.hasGivenBirth,
      damId,
      sireId,
      notes: values.notes.trim() || null,
    },
  };
}
