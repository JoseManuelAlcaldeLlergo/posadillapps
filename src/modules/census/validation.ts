import { formatDate } from '@/core/export';
import { normalizeName } from '@/core/text';

import { SEX_LABELS } from './labels';
import type { SheepBulkChanges, SheepDetailsInput } from './repository';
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

/** Form to change several animals at once. Empty fields do not change. */
export type BulkEditValues = {
  /** null: unchanged. */
  sex: SheepSex | null;
  /** Empty: unchanged. */
  breed: string;
  groupName: string;
  /** null: unchanged. */
  birthDate: string | null;
  /** null: unchanged. */
  hasGivenBirth: boolean | null;
};

export type BulkEditErrors = Partial<Record<keyof BulkEditValues, string>> & {
  /** Nothing was filled in. */
  form?: string;
};

export type BulkEditResult = { ok: true; changes: SheepBulkChanges } | { ok: false; errors: BulkEditErrors };

export function validateBulkEdit(values: BulkEditValues, today: string): BulkEditResult {
  const changes: SheepBulkChanges = {};
  if (values.sex) changes.sex = values.sex;
  const breed = optionalText(values.breed);
  if (breed) changes.breed = breed;
  const groupName = optionalText(values.groupName);
  if (groupName) changes.groupName = groupName;
  if (values.birthDate) {
    if (values.birthDate > today) {
      return { ok: false, errors: { birthDate: 'La fecha de nacimiento no puede ser futura' } };
    }
    changes.birthDate = values.birthDate;
  }
  if (values.hasGivenBirth !== null) changes.hasGivenBirth = values.hasGivenBirth;
  if (Object.keys(changes).length === 0) {
    return { ok: false, errors: { form: 'Rellena al menos un dato para cambiarlo' } };
  }
  return { ok: true, changes };
}

/** `Raza: Merina · Ha parido: sí`, for the confirmation. */
export function describeBulkChanges(changes: SheepBulkChanges): string {
  const parts: string[] = [];
  if (changes.sex) parts.push(`Sexo: ${SEX_LABELS[changes.sex].toLowerCase()}`);
  if (changes.breed) parts.push(`Raza: ${changes.breed}`);
  if (changes.groupName) parts.push(`Lote: ${changes.groupName}`);
  if (changes.birthDate) parts.push(`Nacimiento: ${formatDate(changes.birthDate)}`);
  if (changes.hasGivenBirth !== undefined) parts.push(`Ha parido: ${changes.hasGivenBirth ? 'sí' : 'no'}`);
  return parts.join(' · ');
}
