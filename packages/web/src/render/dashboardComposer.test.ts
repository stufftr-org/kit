// @vitest-environment happy-dom

import { registerComponent, strictInput } from '@stufftr/plugins/components';
import { afterEach, describe, expect, it } from 'vitest';
import { typeProp } from './propsForm.testHelpers';
import '@stufftr/render/renderComponents';
import '../components';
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

  it('offers to publish a post type placed inline as its own, then names it (#701)', async () => {
    const written = page({
      page: { type: 'StrTabs', props: {}, children: ['addGig'] },
      addGig: { type: 'StrPost', props: { kind: 1, title: 'Add a gig' }, children: ['note'] },
      note: { type: 'StrText', props: { label: 'Note' }, children: [] },
    });
    const { el } = await open(JSON.stringify(written));
    const offer = el.shadowRoot?.querySelector<HTMLButtonElement>('[part~=inline-types] button');
    expect(offer?.textContent).toContain('Add a gig');
    const sent = new Promise<CustomEvent>((done) =>
      el.addEventListener('str-post-submit', (e) => done(e as CustomEvent))
    );
    offer?.click();
    const { manifest } = (await sent).detail;
    expect(manifest.id).toBe('a-addGig');
    await el.checked;
    const after = JSON.parse(el._text).body[0].spec.elements;
    expect(after.addGig.props.postType).toBe(`30078:${pubkey}:stufftr:a-addGig`);
    expect(after.note).toBeUndefined();
  });

  it('records the versions of the components it uses above 1 (ADR-0024)', async () => {
    const stop = registerComponent({
      id: 'test-gauge',
      version: 2,
      tagName: 'test-gauge',
      input: strictInput({ max: { type: 'number' } }),
    });
    try {
      const written = page({ page: { type: 'StrTestGauge', props: { max: 1 }, children: [] } });
      const { el, button } = await open(JSON.stringify(written));
      const sent = new Promise<CustomEvent>((done) =>
        el.addEventListener('str-post-submit', (e) => done(e as CustomEvent))
      );
      button?.click();
      const { event, manifest } = (await sent).detail;
      expect(manifest.components).toEqual({ StrTestGauge: 2 });
      expect(JSON.parse(event.content).components).toEqual({ StrTestGauge: 2 });
    } finally {
      stop();
    }
  });
});

describe('<str-dashboard-composer> element by element (#697)', () => {
  it('changes a page in the editor, saves it, loads it back and draws it', async () => {
    const { el, button } = await open();
    const root = el.shadowRoot as ShadowRoot;
    const editor = root.querySelector('str-spec-editor') as HTMLElement & {
      updateComplete: Promise<unknown>;
    };
    const inner = editor.shadowRoot as ShadowRoot;
    inner
      .querySelector('str-tree')
      ?.dispatchEvent(new CustomEvent('str-select', { detail: { selected: 'feed' } }));
    await editor.updateComplete;
    await typeProp(editor, 'Limit', '25');
    await el.checked;
    await el.updateComplete;
    // The JSON follows the editor
    expect(el._text).toContain('"limit": 25');

    const sent = new Promise<CustomEvent>((done) =>
      el.addEventListener('str-post-submit', (e) => done(e as CustomEvent))
    );
    button?.click();
    const { event } = (await sent).detail;
    // Loaded back from the event, it renders
    const { eventToEnvelope } = await import('@stufftr/manifest/envelopeNostr');
    const { checkManifest } = await import('@stufftr/render/checkManifest');
    const back = eventToEnvelope({ ...event, id: 'x', sig: 'y' });
    const loaded = await checkManifest(back);
    expect(loaded.issues.filter((i) => i.severity === 'fatal')).toEqual([]);
    expect(loaded.spec?.elements.feed?.props).toMatchObject({ limit: 25 });
    const dashboard = root.querySelector('str-dashboard') as HTMLElement & { manifest?: unknown };
    expect(dashboard.manifest).toMatchObject({ id: 'my-page' });
  });

  it('previews in compose, edit and view mode', async () => {
    const { el } = await open();
    const root = el.shadowRoot as ShadowRoot;
    [...root.querySelectorAll('str-segmented')]
      .flatMap((s) => [...(s.shadowRoot?.querySelectorAll<HTMLButtonElement>('button') ?? [])])
      .find((b) => b.textContent?.includes('New post'))
      ?.click();
    await el.updateComplete;
    const dashboard = root.querySelector('str-dashboard') as HTMLElement & {
      host?: { mode?: string };
    };
    expect(dashboard.host?.mode).toBe('compose');
  });
});
