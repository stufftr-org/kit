// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fetchAggregate = vi.fn();
vi.mock('@stufftr/render/aggregateSource', async (original) => ({
  ...(await original<typeof import('@stufftr/render/aggregateSource')>()),
  fetchAggregate,
}));

const { AGGREGATE_DELAY } = await import('./aggregateElement');
type StrAggregate = import('./aggregateElement').StrAggregate;

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const aggregate = [{ op: 'count', as: 'reviews' }];

async function numbers(props: Partial<StrAggregate>) {
  const el = document.createElement('str-aggregate') as StrAggregate;
  Object.assign(el, { aggregate, ...props });
  const results: unknown[] = [];
  el.addEventListener('str-aggregate-change', (e) =>
    results.push((e as CustomEvent).detail.result)
  );
  document.body.append(el);
  await settle();
  await el.updateComplete;
  return { el, results, text: () => el.shadowRoot?.textContent?.replace(/\s+/g, ' ') ?? '' };
}

beforeEach(() => fetchAggregate.mockReset());
afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe('<str-aggregate> (#696)', () => {
  it('shows its numbers by `as` and gives them out for state', async () => {
    fetchAggregate.mockResolvedValue({ result: { reviews: 12 }, count: 12, capped: false });
    const { text, results } = await numbers({ maxEvents: 500 });
    expect(text()).toContain('reviews 12');
    expect(results).toEqual([{ reviews: 12 }]);
  });

  it('shows a count as “500+” when maxEvents was reached', async () => {
    fetchAggregate.mockResolvedValue({ result: { reviews: 500 }, count: 500, capped: true });
    const { text } = await numbers({ maxEvents: 500 });
    expect(text()).toContain('500+');
    expect(text()).toContain('Of the newest 500 posts');
  });

  it('hides itself with nothing to count (hideEmpty)', async () => {
    fetchAggregate.mockResolvedValue({ result: { reviews: 0 }, count: 0, capped: false });
    const { el } = await numbers({ hideEmpty: true });
    expect(el.hidden).toBe(true);
    expect(el.shadowRoot?.querySelector('dl')).toBeNull();
  });

  it('waits for a bound filter to stop changing before it loads again', async () => {
    fetchAggregate.mockResolvedValue({ result: { reviews: 1 }, count: 1, capped: false });
    const { el } = await numbers({ filters: [{ '#t': 'a' }] });
    expect(fetchAggregate).toHaveBeenCalledTimes(1);
    vi.useFakeTimers();
    for (const t of ['ab', 'abc', 'abcd']) {
      el.filters = [{ '#t': t }];
      await el.updateComplete;
      vi.advanceTimersByTime(AGGREGATE_DELAY / 2);
    }
    expect(fetchAggregate).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(AGGREGATE_DELAY);
    expect(fetchAggregate).toHaveBeenCalledTimes(2);
    expect(fetchAggregate.mock.calls[1]?.[1]).toMatchObject({ filters: [{ '#t': 'abcd' }] });
  });

  it('loads at once when its aggregate comes after it was placed (#705 review)', async () => {
    fetchAggregate.mockResolvedValue({ result: { reviews: 1 }, count: 1, capped: false });
    const { el } = await numbers({ aggregate: [] });
    expect(fetchAggregate).not.toHaveBeenCalled();
    el.aggregate = aggregate as never;
    await el.updateComplete;
    await settle();
    expect(fetchAggregate).toHaveBeenCalledTimes(1);
  });
});
