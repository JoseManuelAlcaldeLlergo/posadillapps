import { validateSheepForm, type SheepFormValues } from '../validation';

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
