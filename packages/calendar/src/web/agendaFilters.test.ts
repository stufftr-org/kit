// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';

const A = 'a'.repeat(64);
const CALENDAR = `31924:${A}:prague`;

const signedIn: { me?: string } = {};
const ANSWER = {
  id: '1',
  kind: 31925,
  pubkey: A,
  created_at: 1,
  content: '',
  sig: '',
  tags: [
    ['a', `31923:${A}:fest`],
    ['status', 'tentative'],
  ],
};

vi.mock('@stufftr/posts', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  fetchFeedEvents: async () => ({ events: [], readRelays: undefined }),
  fetchFeedInteractions: async () => ({ interactionEvents: [], profileMap: {} }),
}));
vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  resolveLists: async () => [`31923:${A}:gig`],
  resolvePeople: async () => [A],
  knownPublicKey: () => signedIn.me,
  hasNostrSigner: () => false,
  fetchEvents: async () => [ANSWER],
}));

await import('./agenda');

const settle = async (el: HTMLElement) => {
  for (let i = 0; i < 6; i++) {
    await (el as unknown as { updateComplete: Promise<unknown> }).updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
};

type Agenda = HTMLElement & { _filters?: Record<string, unknown>[] };

async function agenda(props: Record<string, unknown>) {
  const el = document.createElement('str-calendar-agenda') as Agenda;
  Object.assign(el, { filterBar: true, from: '2026-12-18', ...props });
  document.body.append(el);
  await settle(el);
  return el;
}

const bar = (el: HTMLElement) => {
  const filters = el.shadowRoot?.querySelector('str-list-filters');
  if (!filters?.shadowRoot) throw new Error('No filter bar');
  return filters.shadowRoot;
};
const press = async (el: HTMLElement, label: string) => {
  // A removable chip's × is in the chip's own shadow root
  const chips = [...bar(el).querySelectorAll('str-removable-chip')].flatMap((chip) => [
    ...(chip.shadowRoot?.querySelectorAll('button') ?? []),
  ]);
  const found = [...bar(el).querySelectorAll('button'), ...chips].find(
    (b) => b.textContent?.includes(label) || b.getAttribute('aria-label')?.includes(label)
  );
  found?.click();
  await settle(el);
  return found;
};

afterEach(() => {
  document.body.innerHTML = '';
});

describe('removable filters of an agenda (#700)', () => {
  it('widens beyond the community’s people and topic, and resets', async () => {
    const el = await agenda({ filters: [{ authors: [A], '#t': ['punk'] }] });
    expect(el._filters?.[0]?.authors).toEqual([A]);
    await press(el, 'Remove People');
    expect(el._filters?.[0]?.authors).toBeUndefined();
    expect(el._filters?.[0]?.['#t']).toEqual(['punk']);
    await press(el, 'Remove Topic');
    expect(el._filters?.[0]?.['#t']).toBeUndefined();
    await press(el, 'Reset to the community');
    expect(el._filters?.[0]?.authors).toEqual([A]);
    expect(el._filters?.[0]?.['#t']).toEqual(['punk']);
  });

  it('removes a calendar: events by day instead of the calendar’s', async () => {
    const el = await agenda({ filters: [{ addresses: { $list: CALENDAR } }] });
    expect(el._filters).toEqual([{ kinds: [31923], authors: [A], '#d': ['gig'], limit: 500 }]);
    await press(el, 'Remove Calendar');
    expect(JSON.stringify(el._filters)).not.toContain('"gig"');
    expect(JSON.stringify(el._filters)).toContain('"#D"');
  });

  it('adds what the people the reader follows may go to, once signed in', async () => {
    const el = await agenda({ filters: [{ '#t': ['punk'] }] });
    await press(el, '+ Filter');
    const choose = async (label: string, value: string) => {
      const select = bar(el).querySelector<HTMLSelectElement>(`select[aria-label="${label}"]`);
      if (!select) throw new Error(`no ${label}`);
      select.value = value;
      select.dispatchEvent(new Event('change'));
      await settle(el);
    };
    const submit = async () => {
      bar(el)
        .querySelector('form')
        ?.dispatchEvent(new Event('submit', { cancelable: true }));
      await settle(el);
    };
    await choose('+ Filter', 'rsvp');
    await choose('Whose', 'follows');
    await choose('Answer', 'tentative');
    await submit();
    expect(bar(el).querySelector('[role=status]')?.textContent).toBe('Sign in first');
    signedIn.me = A;
    await submit();
    const chips = [...bar(el).querySelectorAll('str-removable-chip')];
    expect(chips.map((chip) => chip.getAttribute('value'))).toEqual([
      '#punk',
      'people you follow (maybe)',
    ]);
    expect(el._filters).toContainEqual(expect.objectContaining({ '#d': ['fest'] }));
    // Changed beside the chip, without adding it again
    await choose('Answer', 'accepted');
    expect(JSON.stringify(el._filters)).not.toContain('fest');
    await choose('Answer', 'accepted,tentative');
    expect(JSON.stringify(el._filters)).toContain('fest');
    await press(el, "Remove Who's going");
    expect(JSON.stringify(el._filters)).not.toContain('fest');
  });

  it('keeps a locked calendar', async () => {
    const el = await agenda({
      filters: [{ addresses: { $list: CALENDAR } }],
      lockFilters: ['calendar'],
    });
    expect(await press(el, 'Remove Calendar')).toBeUndefined();
  });
});
