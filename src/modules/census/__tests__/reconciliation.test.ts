import { deriveCodes } from '../codes';
import { parseMicrochipFile } from '../microchips';
import { laterDate, reconcile, totalRead, type CensusAnimal } from '../reconciliation';

const A = '724010000000001';
const B = '724010000000002';
const C = '724010000000003';
const D = '724010000000004';
const E = '724010000000005';

const animal = (id: number, electronicCode: string, status: CensusAnimal['status']): CensusAnimal => ({
  id,
  electronicCode,
  status,
  lastReadAt: '2026-01-01',
});

describe('reconcile', () => {
  it('puts every code in a new census among the added ones', () => {
    const result = reconcile(parseMicrochipFile([A, B].join('\r\n')), []);
    expect(result.added).toEqual([deriveCodes(A), deriveCodes(B)]);
    expect(result.confirmed).toEqual([]);
    expect(result.notRead).toEqual([]);
    expect(totalRead(result)).toBe(2);
  });

  it('classifies confirmed, added, removed read and not read animals', () => {
    const census = [
      animal(1, A, 'active'),
      animal(2, B, 'pending_review'),
      animal(3, C, 'removed'),
      animal(4, D, 'active'),
    ];
    const result = reconcile(parseMicrochipFile([A, B, C, E, 'xx'].join('\n')), census);

    expect(result.confirmed.map((row) => row.id)).toEqual([1, 2]);
    expect(result.confirmed[0].codes).toEqual(deriveCodes(A));
    expect(result.added).toEqual([deriveCodes(E)]);
    expect(result.removedRead.map((row) => row.id)).toEqual([3]);
    expect(result.notRead.map((row) => row.id)).toEqual([4]);
    expect(result.errors).toHaveLength(1);
    expect(totalRead(result)).toBe(4);
  });

  it('keeps pending animals that are still not read among the not read ones, but never removed ones', () => {
    const census = [animal(1, A, 'pending_review'), animal(2, B, 'removed'), animal(3, C, 'active')];
    const result = reconcile(parseMicrochipFile(C), census);
    expect(result.notRead.map((row) => row.id)).toEqual([1]);
  });

  it('confirms every animal when the same file is read again', () => {
    const file = parseMicrochipFile([A, B, C].join('\r\n'));
    const census = [animal(1, A, 'active'), animal(2, B, 'active'), animal(3, C, 'active')];
    const result = reconcile(file, census);
    expect(result.confirmed).toHaveLength(3);
    expect(result.added).toEqual([]);
    expect(result.notRead).toEqual([]);
  });

  it('passes on errors and duplicates of the file', () => {
    const result = reconcile(parseMicrochipFile([A, A, '123'].join('\n')), []);
    expect(result.duplicateCount).toBe(1);
    expect(result.errors).toEqual([{ line: 3, original: '123', reason: 'length' }]);
  });
});

describe('laterDate', () => {
  it('keeps the later of the two dates', () => {
    expect(laterDate(null, '2026-12-04')).toBe('2026-12-04');
    expect(laterDate('2026-11-01', '2026-12-04')).toBe('2026-12-04');
    expect(laterDate('2027-01-10', '2026-12-04')).toBe('2027-01-10');
  });
});
