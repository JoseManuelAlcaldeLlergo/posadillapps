import { countText, lastReadText, monthsBefore, sexAndBreed } from '../format';

describe('census format', () => {
  it('subtracts months, clamping the day to shorter months', () => {
    expect(monthsBefore('2026-12-04', 1)).toBe('2026-11-04');
    expect(monthsBefore('2026-02-15', 3)).toBe('2025-11-15');
    expect(monthsBefore('2027-03-31', 1)).toBe('2027-02-28');
    expect(monthsBefore('2028-08-31', 6)).toBe('2028-02-29');
  });

  it('joins sex and breed when known', () => {
    expect(sexAndBreed({ sex: 'female', breed: 'Merina' })).toBe('Hembra · Merina');
    expect(sexAndBreed({ sex: 'male', breed: null })).toBe('Macho');
    expect(sexAndBreed({ sex: 'unknown', breed: 'Merina' })).toBe('Merina');
    expect(sexAndBreed({ sex: 'unknown', breed: null })).toBeNull();
  });

  it('shows the last reading as dd-mm-aaaa', () => {
    expect(lastReadText('2026-12-04')).toBe('Última lectura: 04-12-2026');
    expect(lastReadText(null)).toBe('Sin lecturas');
  });

  it('uses singular and plural', () => {
    expect(countText(1, 'nueva', 'nuevas')).toBe('1 nueva');
    expect(countText(0, 'nueva', 'nuevas')).toBe('0 nuevas');
  });
});
