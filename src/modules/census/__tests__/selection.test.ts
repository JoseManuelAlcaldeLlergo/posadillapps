import { formatSheepIds, parseSheepIds } from '../selection';

describe('selection in the route', () => {
  it('goes there and back', () => {
    expect(parseSheepIds(formatSheepIds(new Set([3, 8, 15])))).toEqual([3, 8, 15]);
  });

  it('ignores what is not an id and repeated ids', () => {
    expect(parseSheepIds('3,,x,8,-1,0,8,2.5')).toEqual([3, 8]);
    expect(parseSheepIds(undefined)).toEqual([]);
    expect(parseSheepIds(['1', '2'])).toEqual([1, 2]);
  });
});
