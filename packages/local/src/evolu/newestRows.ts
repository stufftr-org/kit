/** Rows that several owners have, e.g. a storage's epochs, read as one */

export interface EvoluRow {
  id: string;
  ownerId: string | null;
  isDeleted: number | null;
  createdAt: string | null;
  updatedAt: string | null;
}

/** When a row was changed last (ms) */
export const changedAt = (row: EvoluRow): number =>
  Date.parse(row.updatedAt ?? row.createdAt ?? '') || 0;

/**
 * Each row once, the newest where several owners have it, without the removed ones; `owners`: later
 * ones win a tie; `at`: when its content was written
 */
export function newestRows<T extends EvoluRow>(
  rows: readonly T[],
  owners: readonly string[],
  at: (row: T) => number = changedAt
): T[] {
  const byId = new Map<string, T>();
  const rank = (row: T) => owners.indexOf(row.ownerId ?? '');
  for (const row of [...rows].sort((a, b) => rank(a) - rank(b))) {
    const known = byId.get(row.id);
    if (!known || at(row) >= at(known)) byId.set(row.id, row);
  }
  return [...byId.values()].filter((row) => row.isDeleted !== 1);
}
