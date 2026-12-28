// @vitest-environment happy-dom
import { datePlugin } from '@stufftr/plugin-date';
import { registerField } from '@stufftr/plugins/fields';
import type { SignedEvent } from '@stufftr/signer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ fetchEvents: vi.fn(), publishPost: vi.fn() }));
const ME = 'a'.repeat(64);
vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<typeof import('@stufftr/signer')>()),
  fetchEvents: mocks.fetchEvents,
  getPublishRelays: async () => ['wss://mine.example'],
  knownPublicKey: () => ME,
}));
vi.mock('@stufftr/posts', async (original) => ({
  ...(await original<typeof import('@stufftr/posts')>()),
  publishPost: mocks.publishPost,
}));

registerField(datePlugin);
await import('./calendarImport');

const event = (d: string, title: string, start: string, pubkey = ME) =>
  ({
    id: d,
    sig: '',
    kind: 31922,
    pubkey,
    created_at: 1,
    content: '',
    tags: [
      ['d', d],
      ['title', title],
      ['start', start],
    ],
  }) as SignedEvent;

const vevent = (uid: string, title: string, day: string, more = '') =>
  `BEGIN:VEVENT\r\nUID:${uid}\r\nSUMMARY:${title}\r\nDTSTART;VALUE=DATE:${day}\r\n${more}END:VEVENT\r\n`;
const FILE = `BEGIN:VCALENDAR\r\n${[
  vevent('1', 'Kreator', '20990301'),
  vevent('2', 'Slayer', '20990302'),
  vevent('3', 'Doctor', '20990303', 'CLASS:PRIVATE\r\n'),
  vevent('4', 'Sodom', '20010303'),
].join('')}END:VCALENDAR`;

async function imported(properties: object = {}) {
  const element = Object.assign(document.createElement('str-calendar-import'), properties);
  document.body.append(element);
  const leaked = vi.fn();
  for (const type of ['files', 'change', 'str-state-change', 'str-post-published'])
    document.body.addEventListener(type, leaked);
  await element._store.open(new File([FILE], 'a.ics'));
  await element.updateComplete;
  const list = element.shadowRoot?.querySelector('str-import-list');
  if (!list) throw new Error('no list');
  const root = () => list.shadowRoot as ShadowRoot;
  const days = () => root().querySelector('str-calendar-days')?.shadowRoot as ShadowRoot;
  const settled = () =>
    vi.waitFor(async () => {
      await element.updateComplete;
      await list.updateComplete;
      const { searching, progress } = element._store.get();
      expect(searching || progress).toBeFalsy();
    });
  await settled();
  const rows = async () => {
    await root().querySelector('str-calendar-days')?.updateComplete;
    return [...(days()?.querySelectorAll('.agenda-row') ?? [])].map((row) => ({
      title: row.querySelector('.agenda-title')?.textContent?.trim(),
      badge: row.querySelector('.str-badge')?.textContent,
      tick: row.querySelector('input') as HTMLInputElement,
    }));
  };
  const button = (label: string) =>
    [...root().querySelectorAll('button')].find((b) => b.textContent?.trim().startsWith(label));
  return { root, rows, button, settled, leaked };
}

beforeEach(() => {
  localStorage.clear();
  mocks.publishPost.mockReset().mockImplementation(async ({ dTag, values }) => ({
    events: [event(dTag, values.title, values.when.start)],
    afterPublishErrors: [],
  }));
  mocks.fetchEvents
    .mockReset()
    .mockImplementation(async (filter) =>
      Array.isArray(filter) ? [] : [event('ics:1', 'Kreator', '2099-03-01')]
    );
});
afterEach(() => document.body.replaceChildren());

describe('<str-calendar-import> (#775)', () => {
  it('lists what the file has by day, with what each is; private ones only as a count', async () => {
    const { rows, root } = await imported({ tags: { t: ['prague'] } });
    expect((await rows()).map(({ title, badge }) => [title, badge])).toEqual([
      ['Kreator', 'Published'],
      ['Slayer', 'New'],
    ]);
    const text = root().textContent ?? '';
    expect(text).toContain('1 event marked private');
    expect(text).not.toContain('Doctor');
    expect(text).toContain('#prague');
    // Neither the private entry nor the past one is asked for
    const asked = JSON.stringify(mocks.fetchEvents.mock.calls);
    expect(asked).toContain('ics:2');
    expect(asked).not.toMatch(/ics:[34]/);
  });

  it('looks for past events once they are shown', async () => {
    const { button, rows, settled } = await imported();
    button('Past')?.click();
    await settled();
    expect((await rows()).map(({ title }) => title)).toContain('Sodom');
    expect(JSON.stringify(mocks.fetchEvents.mock.calls)).toContain('ics:4');
  });

  it('publishes the ticked ones on a click only, and tells the page nothing', async () => {
    const { button, rows, settled, leaked } = await imported();
    const [, slayer] = await rows();
    slayer?.tick.click();
    await settled();
    expect(mocks.publishPost).not.toHaveBeenCalled();
    button('Publish 1')?.click();
    await settled();
    expect(mocks.publishPost).toHaveBeenCalledTimes(1);
    expect(mocks.publishPost.mock.calls[0]?.[0].values.title).toBe('Slayer');
    expect((await rows())[1]?.badge).toBe('Published');
    expect(leaked).not.toHaveBeenCalled();
  });
});
