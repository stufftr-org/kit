import { describe, expect, it } from 'vitest';
import { migrateListProps } from './listMigration';

describe('lists written before `filters` (#1028)', () => {
  it('turns authors and tags into one filter, also those from the page’s state', () => {
    const authors = '30000:pk:scene';
    const genre = { $state: '/genre' };
    expect(migrateListProps({ kinds: [1], authors, tags: { t: genre, g: ['u2fk'] } })).toEqual({
      kinds: [1],
      filters: [{ authors, '#t': genre, '#g': ['u2fk'] }],
    });
  });

  it('turns a calendar and a place into theirs', () => {
    const props = { calendar: '31924:pk:club', near: 'u2fkb', radius: 10, nearName: 'Prague' };
    expect(migrateListProps(props)).toEqual({
      filters: [{ addresses: { $list: '31924:pk:club' } }],
      place: { near: 'u2fkb', radius: 10, names: 'Prague' },
    });
  });

  it('leaves the new props alone, and fails rather than show everything', () => {
    const props = { filters: [{ '#t': 'punk' }], place: { names: 'Prague' }, limit: 5 };
    expect(migrateListProps(props)).toEqual(props);
    expect(migrateListProps({ limit: 5 })).toEqual({ limit: 5 });
    expect(() => migrateListProps({ tags: { $state: '/tags' } })).toThrow();
  });
});
