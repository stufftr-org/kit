// @vitest-environment happy-dom
/** The manifests a reader adds to the menu (#943) */
import { registerManifestAt } from '@stufftr/manifest/lookup';
import type { StrTree } from '@stufftr/ui/web/tree';
import { afterEach, beforeAll, expect, it } from 'vitest';
import type { StrAppNav } from './appNav';
import { menuProperties } from './manifest';
import './appNav';

const [gigs, plans] = ['gigs', 'plans'].map((id) => `30078:${'b'.repeat(64)}:stufftr:${id}`) as [
  string,
  string,
];
const manifest = (name: string) => ({
  $schema: 'stufftr:manifest@0.1.0',
  id: name,
  version: '1.0.0',
  metadata: { name },
  body: [
    {
      format: 'json-render@0.24',
      spec: { root: 'it', elements: { it: { type: 'StrText', props: {}, children: [] } } },
    },
  ],
});
const stops = [
  registerManifestAt(gigs, manifest('Gigs')),
  registerManifestAt(plans, manifest('Plans')),
];
beforeAll(() => import('./pages'), 20_000);
afterEach(() => document.body.replaceChildren());

/** A menu whose `added` and `manifest` are kept as a manifest's state keeps them */
function show(input: Record<string, unknown>) {
  const nav = document.createElement('str-app-nav') as StrAppNav;
  const state = { chats: false, ...input };
  const set = (values: object) => Object.assign(nav, menuProperties(Object.assign(state, values)));
  nav.addEventListener('str-menu-added', (e) => set((e as CustomEvent).detail));
  set({});
  document.body.append(nav);
  const trees = () => [...(nav.shadowRoot?.querySelectorAll<StrTree>('str-tree') ?? [])];
  const lines = () =>
    trees()
      .flatMap((tree) => tree.items)
      .map(({ label, actions = [] }) => [label, actions[actions.length - 1]?.label]);
  const act = (src: string, action: string) =>
    trees()[0]?.dispatchEvent(
      new CustomEvent('str-tree-action', { detail: { id: JSON.stringify([src]), action } })
    );
  return { state, set, lines, act };
}

it('adds the one that was found, also after it was closed, and removes it', async () => {
  const { state, set, lines, act } = show({ manifest: gigs });
  await expect.poll(lines).toEqual([['Gigs', 'Add to the menu']]);
  set({ manifest: '' });
  await expect.poll(lines).toEqual([['Gigs', 'Add to the menu']]);
  act(gigs, 'str-add');
  await expect.poll(lines).toEqual([['Gigs', 'Remove from the menu']]);
  expect(state).toMatchObject({ added: [gigs] });
  act(gigs, 'str-remove');
  await expect.poll(lines).toEqual([]);
  expect(state).toMatchObject({ added: [] });
});

it("lists the app's own first, each once, and offers neither for them", async () => {
  const { lines } = show({ manifests: [{ src: gigs }], added: [gigs, plans] });
  await expect.poll(lines).toEqual([
    ['Gigs', 'Pin'],
    ['Plans', 'Remove from the menu'],
  ]);
  for (const stop of stops) stop();
});
