import type { SheepCodes } from './codes';
import type { MicrochipFile, MicrochipLineError } from './microchips';
import type { SheepStatus } from './types';

/** What the reconciliation needs of each animal already in the census. */
export type CensusAnimal = {
  id: number;
  electronicCode: string;
  status: SheepStatus;
  lastReadAt: string | null;
};

export type ReadAnimal = CensusAnimal & { codes: SheepCodes };

/** Comparison of a reading with the census, shown before confirming the import. */
export type Reconciliation = {
  /** Read and in the census (active or pending review): last reading updated, back to active. */
  confirmed: ReadAnimal[];
  /** Read and not in the census: added as active. */
  added: SheepCodes[];
  /** Read but removed from the census: last reading updated, they stay removed for the user to decide. */
  removedRead: ReadAnimal[];
  /** Active or pending in the census but not read: marked pending review, never removed. */
  notRead: CensusAnimal[];
  errors: MicrochipLineError[];
  duplicateCount: number;
};

/** Compares the codes of a reading with the animals in the census. */
export function reconcile(file: MicrochipFile, census: readonly CensusAnimal[]): Reconciliation {
  const byCode = new Map(census.map((animal) => [animal.electronicCode, animal]));
  const readCodes = new Set(file.codes.map((codes) => codes.electronicCode));

  const confirmed: ReadAnimal[] = [];
  const added: SheepCodes[] = [];
  const removedRead: ReadAnimal[] = [];
  for (const codes of file.codes) {
    const animal = byCode.get(codes.electronicCode);
    if (!animal) added.push(codes);
    else if (animal.status === 'removed') removedRead.push({ ...animal, codes });
    else confirmed.push({ ...animal, codes });
  }

  const notRead = census.filter(
    (animal) => animal.status !== 'removed' && !readCodes.has(animal.electronicCode),
  );

  return {
    confirmed,
    added,
    removedRead,
    notRead,
    errors: file.errors,
    duplicateCount: file.duplicateCount,
  };
}

/** Distinct valid codes read. */
export function totalRead(reconciliation: Reconciliation): number {
  return reconciliation.confirmed.length + reconciliation.added.length + reconciliation.removedRead.length;
}

/** The later of two ISO dates; a reading of an older file never moves the last reading back. */
export function laterDate(current: string | null, reading: string): string {
  return current !== null && current > reading ? current : reading;
}
