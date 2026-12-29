// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { CALENDAR_EVENT_MANIFEST } from '../calendarManifest';
import type { EventFacts } from '../duplicates';
import type { StrEventDuplicates } from './eventDuplicates';

const there = {
  id: '1',
  kind: 31922,
  pubkey: 'b'.repeat(64),
  created_at: 1,
  content: '',
  sig: '',
  tags: [
    ['d', 'x'],
    ['title', 'Doom'],
  ],
};
const find = vi.fn(async (_drafts: EventFacts[]) => [
  [{ event: there, reasons: ['title'], differences: [] }],
]);
vi.mock('../duplicates', async (original) => ({
  ...(await original<typeof import('../duplicates')>()),
  findEventDuplicates: (drafts: EventFacts[]) => find(drafts),
}));
// The opened event's element loads the real `<str-render>`, which the stand-in below replaces
vi.mock('./calendarEvent', () => ({}));
await import('./eventDuplicates');

/** A stand-in for the `<str-render>` drawing the post type */
class FakeRender extends HTMLElement {
  post = CALENDAR_EVENT_MANIFEST;
  host = { mode: 'compose' };
  runtime = { state: () => ({ post: { title: 'Doom', when: { start: '2026-09-20' } } }) };
}
customElements.define('str-render', FakeRender);

async function drawn(mode: string, space = '', attribute = 'x') {
  find.mockClear();
  const render = new FakeRender();
  render.host = { mode };
  const post = Object.assign(document.createElement('str-post'), { space });
  const element = document.createElement('str-event-duplicates') as StrEventDuplicates;
  post.setAttribute(attribute, '');
  post.append(element);
  render.attachShadow({ mode: 'open' }).append(post);
  document.body.append(render);
  await new Promise((resolve) => setTimeout(resolve, 1300));
  await element.updateComplete;
  return element;
}

describe('StrEventDuplicates (#956)', () => {
  it('names the events found, with why, while composing', async () => {
    const element = await drawn('compose');
    const text = element.shadowRoot?.textContent?.replace(/\s+/g, ' ');
    expect(text).toContain('Maybe already on Nostr: Doom (same day, similar title)');
    // The event has no date
    expect(text).toContain('Says something else: When');
    expect(element.hidden).toBe(false);
  });

  it('searches nothing in an edit, a view, for a private space, or when turned off', async () => {
    const cases = [['edit'], ['view'], ['compose', 'g1'], ['compose', '', 'no-similar']] as const;
    // At once: each waits for its values to rest
    const elements = await Promise.all(
      cases.map(([mode, space, attribute]) => drawn(mode, space, attribute))
    );
    expect(find).not.toHaveBeenCalled();
    expect(elements.map((element) => element.hidden)).toEqual(cases.map(() => true));
  });
});
