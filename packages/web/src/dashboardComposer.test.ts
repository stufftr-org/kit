// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import './dashboardComposer';
import type { StrDashboardComposer } from './dashboardComposer';

const pubkey = 'b'.repeat(64);
async function open(text?: string) {
  const el = document.createElement('str-dashboard-composer') as StrDashboardComposer;
  el.pubkey = pubkey;
  document.body.append(el);
  await el.updateComplete;
  if (text !== undefined) el._setText(text);
  await el.updateComplete;
  const button = el.shadowRoot?.querySelector<HTMLButtonElement>('[part~=primary]');
  return { el, button, text: () => el.shadowRoot?.textContent ?? '' };
}
afterEach(() => document.body.replaceChildren());

describe('<str-dashboard-composer>', () => {
  it('starts with an example without problems', async () => {
    const { button, text } = await open();
    expect(text()).toContain('No problems found');
    expect(button?.disabled).toBe(false);
  });

  it('blocks publishing text that is no dashboard', async () => {
    const { button, text } = await open('{ "format": 2');
    expect(text()).toContain('Not valid JSON');
    expect(button?.disabled).toBe(true);
  });

  it('names problems and publishes what was written', async () => {
    const json = '{"format":2,"id":"a","version":"1","later":true,"root":{"component":"nope"}}';
    const { el, button, text } = await open(`Here it is:\n${json}\nEnjoy!`);
    expect(text()).toContain('no component “nope”');
    const sent = new Promise<CustomEvent>((done) =>
      el.addEventListener('str-post-submit', (e) => done(e as CustomEvent))
    );
    button?.click();
    const { event } = (await sent).detail;
    expect(JSON.parse(event.content)).toEqual(JSON.parse(json));
    expect(event.pubkey).toBe(pubkey);
  });
});
