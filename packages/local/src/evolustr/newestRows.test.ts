import { describe, expect, it } from 'vitest';
import { newestRows, type StoredRow } from './evoluStores';

const at = (seconds: number) => new Date(seconds * 1000).toISOString();
const row = (ownerId: string, changed: number, rest: Partial<StoredRow> = {}): StoredRow => ({
  id: 'draft',
  ownerId,
  isDeleted: 0,
  createdAt: at(1),
  updatedAt: at(changed),
  ...rest,
});
const typed = (text: string, updatedAt: number) => JSON.stringify({ text, updatedAt });
const owners = ['old', 'new'];

describe('rows of several epochs, read together (#1022)', () => {
  it('are each there once, the newest, in whichever epoch it is', () => {
    expect(newestRows([row('new', 5), row('old', 9)], owners)).toMatchObject([{ ownerId: 'old' }]);
    expect(newestRows([row('new', 9), row('old', 5)], owners)).toMatchObject([{ ownerId: 'new' }]);
  });

  it('are gone when the newest says so', () => {
    expect(newestRows([row('old', 5), row('new', 9, { isDeleted: 1 })], owners)).toEqual([]);
    expect(newestRows([row('old', 9), row('new', 5, { isDeleted: 1 })], owners)).toHaveLength(1);
  });

  it('count an item by when it was written, not when it was carried on', () => {
    const rows = [
      row('old', 20, { json: typed('newer', 20) }),
      row('new', 30, { json: typed('older, carried later', 10) }),
    ];
    expect(newestRows(rows, owners)).toMatchObject([{ ownerId: 'old' }]);
  });
});
