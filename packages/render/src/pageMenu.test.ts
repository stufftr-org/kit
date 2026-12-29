import { describe, expect, it } from 'vitest';
import { matchingManifests } from './manifestSearch';
import { pageMenu, specMenu } from './pageMenu';

const section = (label: unknown, children: string[], more = {}) => ({
  type: 'StrSection',
  props: { label },
  children,
  ...more,
});

const page = (elements: Record<string, unknown>, state = {}) => ({
  id: 'town',
  version: '1.0.0',
  metadata: { name: 'Town' },
  body: [{ format: 'json-render@0.24', spec: { root: 'page', state, elements } }],
});

const text = { type: 'StrText', props: {}, children: [] };

describe('pageMenu', () => {
  it('has the sections as they nest, through layout, with the components that have entries', async () => {
    const menu = await pageMenu(
      page({
        page: { type: 'StrTabs', props: {}, children: ['talk', 'gigs'] },
        talk: section('Talk', ['split']),
        split: { type: 'StrSplit', props: {}, children: ['chats', 'note'] },
        chats: { type: 'StrChatList', props: {}, children: [] },
        note: text,
        gigs: { ...section('Gigs', ['map']), props: { label: 'Gigs', icon: 'map' } },
        map: section('Map', []),
      }),
      { withEntries: ['str-chat-list'] }
    );
    expect(menu).toEqual({
      name: 'Town',
      entries: [],
      sections: [
        { id: 'talk', label: 'Talk', entries: ['str-chat-list'], children: [] },
        {
          id: 'gigs',
          label: 'Gigs',
          icon: 'map',
          entries: [],
          children: [{ id: 'map', label: 'Map', entries: [], children: [] }],
        },
      ],
    });
  });

  it('leaves out what only drawing can tell', async () => {
    const menu = await pageMenu(
      page({
        page: { type: 'StrStack', props: {}, children: ['admin', 'each', 'named'] },
        admin: section('Admin', [], { visible: { $state: '/isAdmin' } }),
        each: section('Each', [], { repeat: { statePath: '/items' } }),
        named: section({ $state: '/title' }, []),
      })
    );
    expect(menu?.sections).toMatchObject([{ id: 'named', label: 'named' }]);
  });

  it('ends on a page that holds itself, and is none for what is no page', async () => {
    const spec = { root: 'page', elements: { page: section('Round', ['page']) } };
    expect(specMenu(spec as never, []).sections).toMatchObject([{ id: 'page', children: [] }]);
    expect(await pageMenu({ hello: 1 })).toBeUndefined();
    expect(await pageMenu('text')).toBeUndefined();
  });
});

describe('matchingManifests', () => {
  const event = (name: string, d: string, created_at: number) => ({
    id: `${d}${created_at}`,
    sig: '',
    kind: 30078,
    pubkey: 'a'.repeat(64),
    created_at,
    tags: [['d', d] as [string, string]],
    content: JSON.stringify({ ...page({}), metadata: { name } }),
  });
  it('finds by name, only in the newest version of each', () => {
    const events = [
      event('Prague gigs', 'x', 1),
      event('Brno gigs', 'x', 2),
      event('Beer', 'y', 1),
    ];
    expect(matchingManifests(events, 'GIGS').map((r) => r.label)).toEqual(['Brno gigs']);
    expect(matchingManifests([{ ...event('', 'z', 1), content: 'no' }], '')).toEqual([]);
  });
});
