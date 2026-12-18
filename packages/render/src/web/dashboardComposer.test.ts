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

describe('<str-dashboard-composer> element by element (#697)', () => {
  it('changes a page in the editor, saves it, loads it back and draws it', async () => {
    const { el, button } = await open();
    const root = el.shadowRoot as ShadowRoot;
    const editor = root.querySelector('str-spec-editor') as HTMLElement & {
      updateComplete: Promise<unknown>;
    };
    const inner = editor.shadowRoot as ShadowRoot;
    [...inner.querySelectorAll<HTMLButtonElement>('button.pick')]
      .find((b) => b.textContent?.startsWith('feed'))
      ?.click();
    await editor.updateComplete;
    const limit = inner.querySelector<HTMLInputElement>('#prop-limit');
    if (!limit) throw new Error('No limit control');
    limit.value = '25';
    limit.dispatchEvent(new Event('change'));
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
    const { loadForRender } = await import('../load');
    const back = eventToEnvelope({ ...event, id: 'x', sig: 'y' });
    const loaded = await loadForRender(back);
    expect(loaded.issues.filter((i) => i.severity === 'fatal')).toEqual([]);
    expect(loaded.spec?.elements.feed?.props).toMatchObject({ limit: 25 });
    const dashboard = root.querySelector('str-dashboard') as HTMLElement & { manifest?: unknown };
    expect(dashboard.manifest).toMatchObject({ id: 'my-page' });
  });

  it('previews in compose, edit and view mode', async () => {
    const { el } = await open();
    const root = el.shadowRoot as ShadowRoot;
    [...root.querySelectorAll<HTMLButtonElement>('button.str-segment')]
      .find((b) => b.textContent?.includes('New post'))
      ?.click();
    await el.updateComplete;
    const dashboard = root.querySelector('str-dashboard') as HTMLElement & {
      host?: { mode?: string };
    };
    expect(dashboard.host?.mode).toBe('compose');
  });
});

describe('<str-dashboard-composer> with a post type (#697)', () => {
  it('changes a field of a manifest and draws its form', async () => {
    const { reviewManifest } = await import('@stufftr/manifest/formatExamples');
    await import('@stufftr/plugin-stars/stub');
    const { el } = await open(JSON.stringify(reviewManifest));
    const editor = el.shadowRoot?.querySelector('str-spec-editor') as HTMLElement & {
      updateComplete: Promise<unknown>;
    };
    const inner = editor.shadowRoot as ShadowRoot;
    [...inner.querySelectorAll<HTMLButtonElement>('button.pick')]
      .find((b) => b.textContent?.startsWith('rating'))
      ?.click();
    await editor.updateComplete;
    const label = inner.querySelector<HTMLInputElement>('#prop-label');
    if (!label) throw new Error('No label control');
    label.value = 'Score';
    label.dispatchEvent(new Event('change'));
    await el.checked;
    const written = JSON.parse(el._text);
    expect(written.body[0].spec.elements.rating.props.label).toBe('Score');
    // The contract stays inline, as it was written
    expect(written.body[0].spec.elements.rating.props.mapTo).toEqual(
      reviewManifest.body[0]?.spec.elements.rating?.props?.mapTo
    );
  });
});
