// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import '../renderComponents';
import '@stufftr/web/components';
import './dashboardComposer';
import type { StrDashboardComposer } from './dashboardComposer';

const pubkey = 'b'.repeat(64);
async function open(text?: string) {
  const el = document.createElement('str-dashboard-composer') as StrDashboardComposer;
  el.pubkey = pubkey;
  document.body.append(el);
  await el.updateComplete;
  if (text !== undefined) el._setText(text);
  await el.checked;
  await el.updateComplete;
  const button = el.shadowRoot?.querySelector<HTMLButtonElement>('[part~=primary]');
  return { el, button, text: () => el.shadowRoot?.textContent ?? '' };
}
afterEach(() => document.body.replaceChildren());

const page = (elements: Record<string, unknown>) => ({
  id: 'a',
  version: '1',
  body: [{ format: 'json-render@0.24', spec: { root: 'page', elements } }],
});

describe('<str-dashboard-composer>', () => {
  it('starts with an example without problems', async () => {
    const { button, text } = await open();
    expect(text()).toContain('No problems found');
    expect(button?.disabled).toBe(false);
  });

  it('blocks publishing text that is no manifest', async () => {
    const { button, text } = await open('{ "id": "a"');
    expect(text()).toContain('Not valid JSON');
    expect(button?.disabled).toBe(true);
  });

  it('names a spec’s problems, still publishable', async () => {
    const json = JSON.stringify(
      page({ page: { type: 'StrFeed', props: { nope: 1 }, children: [] } })
    );
    const { button, text } = await open(`Here it is:\n${json}\nEnjoy!`);
    expect(text()).toContain('/body/0/spec/elements/page');
    expect(button?.disabled).toBe(false);
  });

  it('blocks a manifest it can’t load', async () => {
    const { button, text } = await open(JSON.stringify({ ...page({}), later: true }));
    expect(text()).toContain('/later');
    expect(button?.disabled).toBe(true);
  });

  it('publishes what was written, as a page', async () => {
    const written = page({ page: { type: 'StrFeed', props: { kinds: [1] }, children: [] } });
    const { el, button } = await open(`Here it is:\n${JSON.stringify(written)}\nEnjoy!`);
    const sent = new Promise<CustomEvent>((done) =>
      el.addEventListener('str-post-submit', (e) => done(e as CustomEvent))
    );
    button?.click();
    const { event } = (await sent).detail;
    expect(JSON.parse(event.content)).toEqual(written);
    expect(event.pubkey).toBe(pubkey);
    expect(event.tags).toContainEqual(['l', 'dashboard', 'stufftr.type']);
  });
});
