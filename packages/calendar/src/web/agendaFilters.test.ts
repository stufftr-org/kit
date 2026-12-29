// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';

const A = 'a'.repeat(64);
const CALENDAR = `31924:${A}:prague`;

vi.mock('@stufftr/posts', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  fetchFeedEvents: async () => ({ events: [], readRelays: undefined }),
  fetchFeedInteractions: async () => ({ interactionEvents: [], profileMap: {} }),
}));
vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  resolveLists: async () => [`31923:${A}:gig`],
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

  it('keeps a locked calendar', async () => {
    const el = await agenda({
      filters: [{ addresses: { $list: CALENDAR } }],
      lockFilters: ['calendar'],
    });
    expect(await press(el, 'Remove Calendar')).toBeUndefined();
  });
});
