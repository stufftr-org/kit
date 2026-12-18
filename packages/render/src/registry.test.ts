import { describe, expect, it } from 'vitest';
import { elementProperties } from './components';
import { registryLookup } from './registry';
import '@stufftr/web/components';
import '@stufftr/calendar/components';

const ctx = (host: Record<string, unknown>) => ({
  id: 'list',
  mode: 'view' as const,
  state: { host },
});

describe('lists’ removable filters on a page (#700)', () => {
  it('shows the bar, passes the manifest’s lock, and the host app’s from /host/lockFilters', () => {
    for (const type of ['StrFeed', 'StrAgenda']) {
      const component = registryLookup(type);
      if (!component) throw new Error(`${type} isn't registered`);
      const props = { authors: ['a'], lockFilters: ['authors'] };
      expect(elementProperties(component, props, ctx({}))).toMatchObject({
        filterBar: true,
        lockFilters: ['authors'],
      });
      expect(elementProperties(component, props, ctx({ lockFilters: true })).hostLockFilters).toBe(
        true
      );
    }
    // Not to components without filters
    const tabs = registryLookup('StrTabs');
    expect(
      tabs && elementProperties(tabs, {}, ctx({ lockFilters: true })).hostLockFilters
    ).toBeUndefined();
  });
});
