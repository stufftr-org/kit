// @vitest-environment happy-dom
import type { SignedEvent } from '@stufftr/signer';
import { afterEach, describe, expect, it, vi } from 'vitest';

const A = 'a'.repeat(64);
const SPAMMER = 'f'.repeat(64);
const event = (pubkey: string, id: string): SignedEvent => ({
  id,
  pubkey,
  kind: 1,
  created_at: 1,
  content: id,
  tags: [
    ['a', '30818:x:garage'],
    ['t', 'punk'],
    ['g', 'u2fk'],
  ],
  sig: '',
});

let found = [event(A, 'member'), event(SPAMMER, 'spam')];
type FetchOptions = { posts: (events: SignedEvent[]) => SignedEvent[] };
const fetchFeedEvents = vi.fn(async (_filters: unknown, { posts }: FetchOptions) => ({
  events: posts(found),
  readRelays: undefined,
}));

vi.mock('@stufftr/posts', async (original) => ({
  ...(await original<typeof import('@stufftr/posts')>()),
  fetchFeedEvents: (filters: unknown, options: FetchOptions) => fetchFeedEvents(filters, options),
  fetchFeedInteractions: async () => ({ interactionEvents: [], profileMap: {} }),
}));

// Reading a list asks relays: none in a test
vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<typeof import('@stufftr/signer')>()),
  resolveLists: async () => ['30818:x:garage'],
}));

const { registerSpamFilter } = await import('@stufftr/posts');
await import('./feed');

const settle = async (el: HTMLElement) => {
  for (let i = 0; i < 6; i++) {
    await (el as unknown as { updateComplete: Promise<unknown> }).updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
};

/** The last query's single filter */
const lastFilter = () => {
  const calls = fetchFeedEvents.mock.calls;
  const filters = calls[calls.length - 1]?.[0];
  return [filters].flat()[0] as Record<string, unknown>;
};

async function feed(props: Record<string, unknown> = {}) {
  const el = document.createElement('str-post-feed');
  Object.assign(el, {
    filterBar: true,
    authors: [A],
    tagFilters: { '#t': ['punk'], '#g': ['u2fk'] },
    within: { '#a': ['30818:x:garage'] },
    ...props,
  });
  document.body.append(el);
  await settle(el);
  return el;
}

const bar = (el: HTMLElement) => {
  const filters = el.shadowRoot?.querySelector('str-list-filters') as HTMLElement;
  return filters.shadowRoot as ShadowRoot;
};
// A removable chip draws its chip and × in its own shadow root
const inChips = (el: HTMLElement, selector: string) =>
  [...bar(el).querySelectorAll('str-removable-chip')].flatMap((chip) => [
    ...(chip.shadowRoot?.querySelectorAll(selector) ?? []),
  ]);
const chips = (el: HTMLElement) =>
  [...inChips(el, '.str-chip'), ...bar(el).querySelectorAll('.str-chip')].map((chip) =>
    chip.textContent?.replace(/\s+/g, ' ').trim()
  );
const button = (el: HTMLElement, label: string) =>
  [...bar(el).querySelectorAll('button'), ...inChips(el, 'button')].find(
    (b) => b.textContent?.includes(label) || b.getAttribute('aria-label')?.includes(label)
  ) as HTMLButtonElement | undefined;
const shown = (el: HTMLElement) =>
  (el as unknown as { events: SignedEvent[] }).events.map((e) => e.id);

afterEach(() => {
  document.body.innerHTML = '';
  fetchFeedEvents.mockClear();
});

it('a feed leaves out answers to other posts, until `replies` is set (#1100)', async () => {
  const all = found;
  const answer: SignedEvent = { ...event(A, 'answer'), tags: [['e', 'elsewhere', '', 'root']] };
  found = [event(A, 'member'), answer];
  const el = await feed({ tagFilters: undefined, within: undefined });
  expect(shown(el)).toEqual(['member']);
  Object.assign(el, { replies: true });
  await settle(el);
  expect(shown(el)).toEqual(['member', 'answer']);
  found = all;
});

describe('removable filters of a feed (#700)', () => {
  it('widens: removing the community’s people loads everyone’s posts, the link stays', async () => {
    const remove = registerSpamFilter((events) => events.filter((e) => e.pubkey !== SPAMMER));
    const el = await feed();
    expect(lastFilter().authors).toEqual([A]);
    expect(chips(el)).toEqual([`People: ${A.slice(0, 12)}… ×`, 'Place: u2fk ×', 'Topic: #punk ×']);
    // A relay that ignores the filter: the spammer isn't one of the people
    expect(shown(el)).toEqual(['member']);

    button(el, 'Remove People')?.click();
    await settle(el);
    expect(lastFilter().authors).toBeUndefined();
    expect(lastFilter()['#a']).toEqual(['30818:x:garage']);
    // Widened: the spam filter is on, and the reader can turn it off
    expect(shown(el)).toEqual(['member']);
    button(el, 'Spam filter off')?.click();
    await settle(el);
    expect(shown(el)).toEqual(['member', 'spam']);
    remove();
  });

  it('changes a filter: another area instead of the community’s', async () => {
    const el = await feed();
    button(el, 'Remove Place')?.click();
    await settle(el);
    button(el, '+ Filter')?.click();
    await settle(el);
    const select = bar(el).querySelector('select') as HTMLSelectElement;
    select.value = 'area';
    select.dispatchEvent(new Event('change'));
    await settle(el);
    const input = bar(el).querySelector('input') as HTMLInputElement;
    input.value = 'u33d';
    input.dispatchEvent(new Event('input'));
    await settle(el);
    bar(el)
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { cancelable: true }));
    await settle(el);
    expect(lastFilter()['#g']).toContain('u33d');
    expect(lastFilter().authors).toEqual([A]);
  });

  it('resets to the community: the props again, and their later changes', async () => {
    const el = await feed();
    button(el, 'Remove Topic')?.click();
    await settle(el);
    expect(lastFilter()['#t']).toBeUndefined();
    button(el, 'Reset to the community')?.click();
    await settle(el);
    expect(lastFilter()['#t']).toEqual(['punk']);
    expect(button(el, 'Reset to the community')).toBeUndefined();
  });

  it('locks: a locked filter has no ×, and the host app’s lock wins', async () => {
    const all = await feed({ lockFilters: true });
    expect(chips(all)).toEqual([`People: ${A.slice(0, 12)}…`, 'Place: u2fk', 'Topic: #punk']);
    expect(button(all, '+ Filter')).toBeUndefined();

    const host = await feed({ lockFilters: true, hostLockFilters: ['topic'] });
    expect(button(host, 'Remove People')).toBeDefined();
    expect(button(host, 'Remove Topic')).toBeUndefined();
  });

  it('says which posts are shown: any of the filters, at the place (#1028)', async () => {
    const venues = { $list: `30003:${A}:prague-venues` };
    const el = await feed({
      authors: undefined,
      tagFilters: undefined,
      within: undefined,
      filters: [{ authors: [A], '#t': ['punk'] }, { links: ['osm:node:1', venues] }],
      place: { near: 'u2fkb', names: ['Prague', 'Praha'] },
    });
    const words = (of: ParentNode) =>
      [...of.querySelectorAll('.str-hint, str-removable-chip')]
        .map((p) => p.textContent?.trim() || p.getAttribute('value'))
        .join(' ');
    expect(words(bar(el))).toBe(
      `${A.slice(0, 12)}… and #punk or osm:node:1 prague-venues and, for all of them, Prague / Praha`
    );
    // Only the one with several conditions is framed
    expect([...bar(el).querySelectorAll('.all')].map(words)).toEqual([
      `${A.slice(0, 12)}… and #punk`,
    ]);
    button(el, 'Remove Topic')?.click();
    await settle(el);
    button(el, 'Remove People')?.click();
    await settle(el);
    expect(JSON.stringify(fetchFeedEvents.mock.lastCall?.[0])).not.toContain(A);
    expect(bar(el).querySelectorAll('.all')).toHaveLength(0);
    expect(chips(el)).toContain('Place: Prague / Praha ×');
  });

  it('adds a post type, and tells apart what the page sets for all (#1028)', async () => {
    const el = await feed({
      authors: undefined,
      tagFilters: undefined,
      filters: [{ manifests: ['venue-review-v1'] }, { '#t': ['punk'] }],
      within: { postType: `30078:${A}:stufftr:gig` },
      kinds: [1],
    });
    const lines = [...bar(el).querySelectorAll('.filter')].map((line) =>
      [...line.querySelectorAll('str-removable-chip')].map((chip) => chip.getAttribute('value'))
    );
    expect(lines).toEqual([['venue-review-v1'], ['#punk']]);
    const details = bar(el).querySelector('details') as HTMLElement;
    const told = [...details.querySelectorAll('str-removable-chip')];
    expect(told.map((chip) => chip.getAttribute('value'))).toEqual(['gig', '1']);
    expect(told.every((chip) => chip.hasAttribute('locked'))).toBe(true);

    button(el, '+ Filter')?.click();
    await settle(el);
    const what = bar(el).querySelector<HTMLSelectElement>('select[aria-label="+ Filter"]');
    if (!what) throw new Error('no choice');
    what.value = 'postType';
    what.dispatchEvent(new Event('change'));
    await settle(el);
    const input = bar(el).querySelector<HTMLInputElement>('input[aria-label="Post type"]');
    if (!input) throw new Error('no input');
    input.value = 'kind1-standard-post';
    input.dispatchEvent(new Event('input'));
    input.form?.dispatchEvent(new Event('submit', { cancelable: true }));
    await settle(el);
    expect(JSON.stringify(fetchFeedEvents.mock.lastCall?.[0])).toContain('kind1-standard-post');
  });

  it('shows no bar on a bare feed', async () => {
    const el = await feed({ filterBar: false });
    expect(el.shadowRoot?.querySelector('str-list-filters')).toBeNull();
  });
});
