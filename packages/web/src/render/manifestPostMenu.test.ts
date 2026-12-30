// @vitest-environment happy-dom
/** The "⋯" of an open manifest is its post's (#944) */

import { envelopeToEvent } from '@stufftr/manifest/envelopeNostr';
import { registerManifestAt } from '@stufftr/manifest/lookup';
import type { SignedEvent } from '@stufftr/signer';
import { afterEach, expect, it, vi } from 'vitest';
import '../components';
import './dashboardElement';
import type { NostrPostMenu } from '../postMenu';
import type { StrDashboard } from './dashboardElement';
import type { StrPost } from './postElement';

const relay = vi.hoisted(() => ({ events: [] as unknown[] }));
vi.mock('@stufftr/render/postAt', async (original) => ({
  ...(await original<typeof import('@stufftr/render/postAt')>()),
  loadPostAt: async () => relay.events,
}));

const author = 'a'.repeat(64);
const manifest = {
  $schema: 'stufftr:manifest@0.1.0',
  id: 'zine',
  version: '1.0.0',
  metadata: { name: 'Zine' },
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'page',
        elements: { page: { type: 'StrSection', props: { label: 'Look' }, children: [] } },
      },
    },
  ],
};
const published: SignedEvent = {
  ...envelopeToEvent(manifest as never, author),
  id: '1'.padStart(64, '0'),
  pubkey: author,
  sig: 's'.repeat(128),
};
const copied = vi.fn(async (_text: string) => undefined);

afterEach(() => {
  document.body.replaceChildren();
  relay.events = [];
  copied.mockClear();
});

async function opened(properties: Partial<StrDashboard>) {
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: copied },
    configurable: true,
  });
  const page = document.createElement('str-dashboard');
  Object.assign(page, { menu: true, ...properties });
  document.body.append(page);
  const menu = () => page.shadowRoot?.querySelector<NostrPostMenu>('str-post-menu') ?? undefined;
  await vi.waitFor(() => expect(menu()?.event).toBeDefined(), 10_000);
  const items = async () => {
    await menu()?.updateComplete;
    const found = menu()?.shadowRoot?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [];
    return [...found].map((item) => ({ item, label: item.textContent?.trim() ?? '' }));
  };
  const press = async (label: string) =>
    (await items()).find((item) => item.label === label)?.item.click();
  return { page, menu, press, labels: async () => (await items()).map(({ label }) => label) };
}

it('has the menu of the event it would be while it is not published', async () => {
  const { labels, press } = await opened({ manifest });
  expect(await labels()).toEqual(['Edit', 'Event to publish', 'Copy JSON', 'On this device']);
  await press('Copy JSON');
  await vi.waitFor(() => expect(copied).toHaveBeenCalled());
  expect(JSON.parse(copied.mock.calls[0]?.[0] ?? '')).toEqual(manifest);
});

it('has the menu of the published event, and its editor in a dialog', async () => {
  const src = `30078:${author}:stufftr:zine`;
  const unregister = registerManifestAt(src, manifest);
  relay.events = [published];
  const { page, menu, labels, press } = await opened({ src });
  await vi.waitFor(() => expect(menu()?.event?.sig).toBe(published.sig));
  expect(await labels()).toEqual(
    expect.arrayContaining(['Edit', "Copy author's npub", 'Copy naddr', 'Copy JSON', 'Raw data'])
  );
  await press('Edit');
  const post = page.shadowRoot?.querySelector<StrPost>('.manifest-editor str-post');
  // Not signed in as its author: written as an extension of it
  await vi.waitFor(() =>
    expect(post?.jsonCodec?.toJson(post.values ?? {})).toMatchObject({ id: 'zine', extends: src })
  );
  unregister();
});

it('says so once its author deleted it', async () => {
  const { page, menu } = await opened({ manifest });
  menu()?.dispatchEvent(new CustomEvent('str-post-deleted', { bubbles: true, composed: true }));
  await page.updateComplete;
  expect(page.shadowRoot?.textContent).toContain('You deleted this post.');
});
