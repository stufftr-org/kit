// @vitest-environment happy-dom
import { registerManifestAt } from '@stufftr/manifest/lookup';
import { loadComponent } from '@stufftr/plugins/components';
import { fetchEvents } from '@stufftr/signer';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import './components';
import './render/dashboardElement';

vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<typeof import('@stufftr/signer')>()),
  fetchEvents: vi.fn(async () => []),
}));

const address = `30078:${'b'.repeat(64)}:stufftr:zine`;
const type = `${address}#review`;

/** A page with a post type of its own (kind 30078) and lists of its posts */
const page = {
  $schema: 'stufftr:manifest@0.1.0',
  id: 'zine',
  version: '1.0.0',
  metadata: { name: 'Zine' },
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'page',
        elements: {
          page: { type: 'StrSection', props: { label: 'Zine' }, children: ['review', 'list'] },
          review: { type: 'StrPost', props: { title: 'Review' }, children: ['text'] },
          text: {
            type: 'StrTextarea',
            props: {
              label: 'Text',
              type: 'string',
              mapTo: [{ kind: 30078, target: 'content', path: 'text' }],
            },
            children: [],
          },
          list: { type: 'StrFeed', props: { postType: type }, children: [] },
        },
      },
    },
  ],
};

const stops: (() => void)[] = [];
beforeAll(async () => {
  stops.push(registerManifestAt(address, page));
  await loadComponent('str-feed');
}, 30_000);
afterEach(() => document.body.replaceChildren());
afterAll(() => {
  for (const stop of stops) stop();
});

/** The kinds asked for posts with the type's label */
const askedKinds = () =>
  vi
    .mocked(fetchEvents)
    .mock.calls.flatMap(([filter]) => [filter].flat())
    .filter((filter) => (filter as { '#l'?: string[] })['#l']?.includes('zine#review'))
    .map(({ kinds }) => kinds);

describe('a list of a post type written inside the page (#802)', () => {
  it('asks for the kinds that type publishes', async () => {
    const element = document.createElement('str-dashboard');
    element.src = address;
    document.body.append(element);
    await expect.poll(askedKinds, { timeout: 5000 }).toContainEqual([30078]);
  });
});
