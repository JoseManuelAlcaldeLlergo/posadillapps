import {
  describeBulkChanges,
  validateBulkEdit,
  validateSheepForm,
  type BulkEditValues,
  type SheepFormValues,
} from '../validation';

const empty: SheepFormValues = {
  sex: 'unknown',
  breed: '',
  birthDate: null,
  groupName: '',
  hasGivenBirth: false,
  damCode: '',
  sireCode: '',
  notes: '',
};

const census: Record<string, number> = { '724010000000001': 1, '724010000000002': 2 };
const findByCode = (code: string) => {
  const id = census[code.replace(/\D/g, '')];
  return id === undefined ? undefined : { id };
};
const TODAY = '2026-12-04';

describe('validateSheepForm', () => {
  it('turns empty texts into nulls and tidies spaces', () => {
    const result = validateSheepForm(
      { ...empty, sex: 'female', breed: '  Merina  ', groupName: ' Lote   1 ', hasGivenBirth: true, notes: ' Cojea ' },
      3,
      findByCode,
      TODAY,
    );
    expect(result).toEqual({
      ok: true,
      value: {
        sex: 'female',
        breed: 'Merina',
        birthDate: null,
        groupName: 'Lote 1',
        hasGivenBirth: true,
        damId: null,
        sireId: null,
        notes: 'Cojea',
      },
    });
  });

  it('resolves the parents typed as codes', () => {
    const result = validateSheepForm(
      { ...empty, damCode: '724 0100 0000 0001', sireCode: '724010000000002' },
      3,
      findByCode,
      TODAY,
    );
    expect(result.ok && result.value).toMatchObject({ damId: 1, sireId: 2 });
  });

  it('rejects unknown parents, the animal itself and the same animal twice', () => {
    expect(validateSheepForm({ ...empty, damCode: '724019999999999' }, 3, findByCode, TODAY)).toEqual({
      ok: false,
      errors: { damCode: 'No hay ningún animal con ese código en el censo' },
    });
    expect(validateSheepForm({ ...empty, sireCode: '724010000000001' }, 1, findByCode, TODAY)).toEqual({
      ok: false,
      errors: { sireCode: 'Un animal no puede ser su propio padre' },
    });
    const same = validateSheepForm(
      { ...empty, damCode: '724010000000001', sireCode: '724010000000001' },
      3,
      findByCode,
      TODAY,
    );
    expect(same).toEqual({ ok: false, errors: { sireCode: 'La madre y el padre no pueden ser el mismo animal' } });
  });

  it('rejects a birth date in the future', () => {
    const result = validateSheepForm({ ...empty, birthDate: '2026-12-05' }, 3, findByCode, TODAY);
    expect(result).toEqual({ ok: false, errors: { birthDate: 'La fecha de nacimiento no puede ser futura' } });
  });
});

describe('validateBulkEdit', () => {
  const empty: BulkEditValues = { sex: null, breed: '', groupName: '', birthDate: null, hasGivenBirth: null };
  const today = '2026-12-07';

  it('keeps only what was filled in', () => {
    expect(validateBulkEdit({ ...empty, breed: '  Merina ', hasGivenBirth: false }, today)).toEqual({
      ok: true,
      changes: { breed: 'Merina', hasGivenBirth: false },
    });
    expect(validateBulkEdit({ ...empty, sex: 'female', groupName: 'Lote 2', birthDate: '2020-05-01' }, today)).toEqual({
      ok: true,
      changes: { sex: 'female', groupName: 'Lote 2', birthDate: '2020-05-01' },
    });
  });

  it('asks for something to change', () => {
    expect(validateBulkEdit({ ...empty, breed: '   ' }, today)).toEqual({
      ok: false,
      errors: { form: 'Rellena al menos un dato para cambiarlo' },
    });
  });

  it('rejects a future birth date', () => {
    const result = validateBulkEdit({ ...empty, birthDate: '2026-12-08' }, today);
    expect(result.ok).toBe(false);
  });
});

describe('describeBulkChanges', () => {
  it('lists the changes for the confirmation', () => {
    expect(
      describeBulkChanges({ sex: 'female', breed: 'Merina', groupName: 'Lote 1', birthDate: '2020-05-01', hasGivenBirth: true }),
    ).toBe('Sexo: hembra · Raza: Merina · Lote: Lote 1 · Nacimiento: 01-05-2020 · Ha parido: sí');
    expect(describeBulkChanges({ hasGivenBirth: false })).toBe('Ha parido: no');
  });
});
