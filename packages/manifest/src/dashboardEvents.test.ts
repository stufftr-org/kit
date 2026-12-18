import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Dashboard } from './dashboard';
import { dashboardToEvent, eventToDashboard, fetchDashboard } from './dashboardEvents';
import { eventToManifest } from './nip78';

const fetchEvents = vi.hoisted(() => vi.fn());
vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<typeof import('@stufftr/signer')>()),
  fetchEvents,
}));

const pubkey = 'a'.repeat(64);
const board: Dashboard = {
  format: 2,
  id: 'scene',
  version: '1',
  metadata: { name: 'Scene', tags: ['punk'] },
  root: { component: 'str-feed' },
};
const stored = (dashboard: Dashboard, at = 1) => ({
  ...dashboardToEvent(dashboard, pubkey),
  created_at: at,
  id: String(at),
  sig: '',
});

describe('dashboard events', () => {
  it('are labelled as dashboards and read back', () => {
    const event = dashboardToEvent(board, pubkey);
    expect(event.tags).toEqual(
      expect.arrayContaining([
        ['d', 'stufftr:scene'],
        ['name', 'Scene'],
        ['t', 'punk'],
      ])
    );
    expect(event.tags.find((t) => t[0] === 'l')?.[1]).toBe('dashboard');
    expect(eventToDashboard(event)?.dashboard).toMatchObject(board);
  });

  it('are not manifests, nor manifests dashboards', () => {
    expect(eventToManifest(stored(board))).toBeFalsy();
    const fields = { format: 2, id: 'm', version: '1', fields: [] };
    const manifest = { ...dashboardToEvent(board), content: JSON.stringify(fields) };
    expect(eventToDashboard(manifest)).toBeUndefined();
  });
});

describe('fetchDashboard', () => {
  beforeEach(() => {
    fetchEvents.mockReset();
  });
  const relay = (...events: ReturnType<typeof stored>[]) =>
    fetchEvents.mockImplementation(async (filter: { '#d': string[] }) =>
      events.filter((e) => e.tags.some((t) => t[0] === 'd' && filter['#d'].includes(t[1] ?? '')))
    );
  const at = (id: string) => `30078:${pubkey}:stufftr:${id}`;

  it('takes the newest version', async () => {
    relay(stored(board, 1), stored({ ...board, version: '2' }, 2));
    expect((await fetchDashboard(at('scene')))?.dashboard?.version).toBe('2');
  });

  it('merges what it extends, and says what is missing', async () => {
    const { root: _root, ...child } = { ...board, id: 'mine', extends: [at('scene'), at('gone')] };
    relay(stored(board), stored(child));
    const found = await fetchDashboard(at('mine'));
    expect(found?.dashboard).toMatchObject({ id: 'mine', root: { component: 'str-feed' } });
    expect(found?.issues.map((i) => i.code)).toEqual(['extends-missing']);
  });

  it('ends with dashboards that extend each other', async () => {
    relay(
      stored({ ...board, extends: at('b') }),
      stored({ ...board, id: 'b', extends: at('scene') })
    );
    expect((await fetchDashboard(at('scene')))?.dashboard?.root).toBeDefined();
  });
});
