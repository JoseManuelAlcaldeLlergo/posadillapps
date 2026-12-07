/**
 * Animals selected in the list travel to the bulk edit and export screens in
 * the route, as `ids=3,8,15`.
 */
export function formatSheepIds(ids: Iterable<number>): string {
  return [...ids].join(',');
}

/** Ids of a route parameter; ignores anything that is not a positive integer. */
export function parseSheepIds(param: string | string[] | undefined): number[] {
  const text = Array.isArray(param) ? param.join(',') : (param ?? '');
  const ids = text
    .split(',')
    .map((part) => Number(part.trim()))
    .filter((id) => Number.isInteger(id) && id > 0);
  return [...new Set(ids)];
}
