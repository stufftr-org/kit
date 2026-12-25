import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readChoices, readLocalOnly } from '../evolustr/syncPrefs';
import { savedBudget } from '../idb/offlineCache';
import { readPrefs } from './relayHealthPrefs';

const values = new Map<string, string>();
beforeEach(() => {
  values.clear();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    length: 0,
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('preferences stored in another shape (#768)', () => {
  it('relay health keeps what fits', () => {
    values.set(
      'stufftr:relay-health:pk',
      '{"lastCheck":5,"muted":"wss://a","dismissed":{"b":"1","c":2}}'
    );
    expect(readPrefs('pk')).toEqual({ lastCheck: 5, muted: [], dismissed: { b: '1' } });
    values.set('stufftr:relay-health:pk', 'null');
    expect(readPrefs('pk')).toEqual({ muted: [], dismissed: {} });
  });

  it('sync choices, local-only names and the budget too', () => {
    values.set('stufftr:evolustr-sync:parts', '{"drafts":false,"posts":"no"}');
    values.set('stufftr:evolustr-sync:local-only', '{"a":1}');
    values.set('stufftr-cache:budget', '{"own":10,"seen":"much"}');
    expect(readChoices()).toEqual({ drafts: false });
    expect(readLocalOnly().size).toBe(0);
    expect(savedBudget()).toEqual({ own: 10 });
  });
});
