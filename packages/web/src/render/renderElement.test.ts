// @vitest-environment happy-dom

import type { RenderComponent } from '@stufftr/render/components';
import type { HostState } from '@stufftr/render/runtime';
import type { Spec } from '@stufftr/render/specTypes';
import { gigManifest, reviewManifest, sceneManifest } from '@stufftr/test-fixtures/formatExamples';
import { twoPostsSpec } from '@stufftr/test-fixtures/twoPosts';
import { describe, expect, it, vi } from 'vitest';
import './renderElement';
import type { StrRender } from './renderElement';
import type { StateChangeDetail } from './renderTypes';

/** A test field: `.value` and `.label`, `str-value-changed` with `{ value }` */
class TestField extends HTMLElement {
  value: unknown;
  label = '';
  errors?: readonly string[];
  type(value: unknown): void {
    this.value = value;
    this.dispatchEvent(new CustomEvent('str-value-changed', { detail: { value } }));
  }
}
customElements.define('test-field', TestField);
customElements.define('test-box', class extends HTMLElement {});
customElements.define('test-button', class extends HTMLElement {});

const field = (type: string): RenderComponent => ({
  type,
  tagName: () => 'test-field',
  props: ['label', 'value', 'options'],
  slots: [],
  field: true,
  events: { value: 'str-value-changed', change: 'str-value-changed' },
  properties: (props, ctx) => ({ ...props, ...(ctx.errors ? { errors: ctx.errors } : {}) }),
});
const box = (type: string, extra: Partial<RenderComponent> = {}): RenderComponent => ({
  type,
  tagName: () => 'test-box',
  props: ['postType', 'filters', 'label'],
  attributes: ['label'],
  slots: ['default'],
  events: {},
  ...extra,
});
const components: Record<string, RenderComponent> = {
  StrPost: box('StrPost', { scope: 'post', events: { submit: 'str-post-submit' } }),
  StrSplit: box('StrSplit', { slots: ['start', 'end'] }),
  StrTabs: box('StrTabs'),
  StrSection: box('StrSection'),
  StrAgenda: box('StrAgenda'),
  StrFeed: box('StrFeed'),
  StrAggregate: box('StrAggregate'),
  StrButton: {
    type: 'StrButton',
    tagName: () => 'test-button',
    props: ['label'],
    slots: [],
    events: { press: 'click' },
  },
  ...Object.fromEntries(
    [
      'StrVenue',
      'StrStars',
      'StrMarkdown',
      'StrText',
      'StrEntity',
      'StrNumber',
      'StrSelect',
      'StrGroup',
    ].map((t) => [t, field(t)])
  ),
};

const specOf = (manifest: { body: Array<{ spec: unknown }> }): Spec =>
  manifest.body[0]?.spec as Spec;

async function draw(
  spec: Spec,
  options: { host?: HostState; handlers?: StrRender['handlers'] } = {}
): Promise<StrRender> {
  const el = document.createElement('str-render');
  el.components = (type) => components[type];
  el.spec = spec;
  if (options.host) el.host = options.host;
  if (options.handlers) el.handlers = options.handlers;
  document.body.append(el);
  await el.updateComplete;
  await settle(el);
  return el;
}

async function settle(el: StrRender): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await el.updateComplete;
}

const body = (el: StrRender) => el.shadowRoot?.querySelector('.body') as HTMLElement;
const fields = (el: StrRender) => [...body(el).querySelectorAll('test-field')] as TestField[];
const issues = (el: StrRender) =>
  [...(el.shadowRoot?.querySelectorAll('.str-error') ?? [])].map((p) => p.textContent ?? '');

describe('<str-render>', () => {
  it('asks one confirmation at a time: a second waits until the first is answered', async () => {
    const el = await draw(specOf(reviewManifest));
    const first = el._confirm({ title: 'First?', message: '' });
    const second = el._confirm({ title: 'Second?', message: '' });
    expect(el._confirming?.confirmation.title).toBe('First?');
    el._answer(true);
    expect(el._confirming?.confirmation.title).toBe('Second?');
    el._answer(false);
    expect(el._confirming).toBeUndefined();
    await expect(Promise.all([first, second])).resolves.toEqual([true, false]);
  });

  it('keeps its state when it gets kept settings with the same content (a new object)', async () => {
    const el = await draw(specOf(reviewManifest));
    el.keepPage = { key: 'page' };
    await settle(el);
    const runtime = el.runtime;
    el.keepPage = { key: 'page' };
    await settle(el);
    expect(el.runtime).toBe(runtime);
    el.keepPage = { key: 'other' };
    await settle(el);
    expect(el.runtime).not.toBe(runtime);
  });

  it('draws the review: a post with its fields, each bound by its id', async () => {
    const el = await draw(specOf(reviewManifest));
    expect(body(el).firstElementChild?.localName).toBe('test-box');
    expect(fields(el).map((f) => f.label)).toEqual(['Venue', 'Rating', 'Review']);
    expect(fields(el).map((f) => f.value)).toEqual([null, null, null]);
    expect(el.runtime?.store.get('/post')).toEqual({ venue: null, rating: null, text: null });
  });

  it('writes a field’s change to /post/<id> and tells the page', async () => {
    const el = await draw(specOf(reviewManifest));
    const changed = vi.fn<(e: CustomEvent<StateChangeDetail>) => void>();
    el.addEventListener('str-state-change', changed as unknown as EventListener);
    fields(el)[2]?.type('Loud and good');
    await settle(el);
    expect(el.runtime?.store.get('/post/text')).toBe('Loud and good');
    expect(changed.mock.calls[0]?.[0].detail.scope).toBe('');
  });

  it('clears a field’s error once it’s gone: a prop left out gets the element’s own (#705 review)', async () => {
    const el = await draw(specOf(reviewManifest));
    const runtime = el.runtime;
    if (!runtime) throw new Error('No runtime');
    // As publishing refuses a field, then the refusal goes
    el._postErrors.set(
      runtime,
      Object.fromEntries(Object.keys(specOf(reviewManifest).elements).map((k) => [k, 'Refused']))
    );
    el.requestUpdate();
    await settle(el);
    expect(fields(el).some((f) => f.errors?.includes('Refused'))).toBe(true);
    el._postErrors.delete(runtime);
    el.requestUpdate();
    await settle(el);
    expect(fields(el).every((f) => f.errors === undefined)).toBe(true);
  });

  it('hides the unset review text in view mode (/host/mode)', async () => {
    const el = await draw(specOf(reviewManifest), { host: { mode: 'view' } });
    expect(fields(el).map((f) => f.label)).toEqual(['Venue', 'Rating']);
    el.host = { mode: 'compose' };
    await settle(el);
    expect(fields(el).map((f) => f.label)).toEqual(['Venue', 'Rating', 'Review']);
  });

  it('shows the currency once a price is typed, also 0', async () => {
    const el = await draw(specOf(gigManifest));
    expect(fields(el).map((f) => f.label)).toEqual(['Line-up', 'Price']);
    fields(el)[1]?.type(0);
    await settle(el);
    expect(fields(el).map((f) => f.label)).toEqual(['Line-up', 'Price', 'Currency']);
  });

  it('doesn’t draw a group’s columns: the group draws its own rows', async () => {
    const el = await draw(specOf(gigManifest));
    expect(fields(el)[0]?.children.length).toBe(0);
  });

  it('gives each post on a page its own state', async () => {
    const el = await draw(twoPostsSpec as unknown as Spec);
    const [first, second] = fields(el);
    first?.type('One');
    await settle(el);
    expect(fields(el).map((f) => f.value)).toEqual(['One', null]);
    expect(second?.value).toBeNull();
    expect(el.runtime?.store.get('/post')).toBeUndefined();
  });

  it('places named slots and tabs; filters outside a post bind to the page’s state', async () => {
    const el = await draw(specOf(sceneManifest));
    const page = body(el).firstElementChild as HTMLElement;
    expect([...page.children].map((c) => c.getAttribute('slot'))).toEqual([
      'start',
      'start',
      'end',
    ]);
    const tabs = page.children[2] as HTMLElement;
    expect([...tabs.children].map((t) => t.getAttribute('label'))).toEqual(['Agenda', 'Reviews']);
    const agenda = tabs.children[0]?.children[0] as HTMLElement & { filters?: unknown };
    expect(agenda.filters).toMatchObject([{ '#t': 'punk' }]);
    (page.querySelector('test-field') as TestField).type('metal');
    await settle(el);
    expect(agenda.filters).toMatchObject([{ '#t': 'metal' }]);
    el.host = { signedIn: true };
    await settle(el);
    expect([...tabs.children].map((t) => t.getAttribute('label'))).toEqual([
      'Agenda',
      'Add a gig',
      'Reviews',
    ]);
  });

  it('publishes from a press, never from a change', async () => {
    const publish = vi.fn();
    const spec = {
      root: 'post',
      elements: {
        post: { type: 'StrPost', props: {}, children: ['title', 'send'] },
        title: {
          type: 'StrText',
          props: { label: 'Title' },
          on: { change: { action: 'publish' } },
        },
        send: { type: 'StrButton', props: { label: 'Send' }, on: { press: { action: 'publish' } } },
      },
    } as unknown as Spec;
    const el = await draw(spec, { handlers: { publish } });
    fields(el)[0]?.type('x');
    await settle(el);
    expect(publish).not.toHaveBeenCalled();
    expect(issues(el).join(' ')).toContain('press');
    (body(el).querySelector('test-button') as HTMLElement).click();
    await settle(el);
    // A control the spec drew, not the post's Publish: the app asks first (review on #705)
    expect(publish).not.toHaveBeenCalled();
    const dialog = el.shadowRoot?.querySelector('str-confirm-dialog') as HTMLElement & {
      heading: string;
    };
    expect(dialog.heading).toBe('Publish under your name?');
    expect(dialog.querySelector('pre')).not.toBeNull();
    dialog.dispatchEvent(new CustomEvent('str-confirm'));
    await settle(el);
    expect(publish).toHaveBeenCalledTimes(1);
  });

  it('takes an equal host as no change, so an element that draws again on changes stops', async () => {
    const spec = { root: 'x', elements: { x: { type: 'StrText', props: {} } } } as unknown as Spec;
    const el = await draw(spec, { host: { mode: 'compose' } });
    const changed = vi.fn();
    el.addEventListener('str-state-change', changed);
    el.host = { mode: 'compose' };
    await settle(el);
    expect(changed).not.toHaveBeenCalled();
    el.host = { mode: 'edit' };
    await settle(el);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('publishes from the post’s own Publish without asking, never from a post shown (review on #705)', async () => {
    const publish = vi.fn();
    const spec = {
      root: 'post',
      elements: {
        post: { type: 'StrPost', props: {}, children: ['send'] },
        send: { type: 'StrButton', props: { label: 'More' }, on: { press: { action: 'publish' } } },
      },
    } as unknown as Spec;
    const el = await draw(spec, { handlers: { publish } });
    body(el).firstElementChild?.dispatchEvent(new CustomEvent('str-post-submit'));
    await settle(el);
    expect(publish).toHaveBeenCalledTimes(1);
    expect(el.shadowRoot?.querySelector('str-confirm-dialog')).toBeNull();
    el.host = { mode: 'view', event: { id: 'e1' } } as never;
    await settle(el);
    (body(el).querySelector('test-button') as HTMLElement).click();
    await settle(el);
    expect(publish).toHaveBeenCalledTimes(1);
    expect(el.shadowRoot?.querySelector('str-confirm-dialog')).toBeNull();
    expect(issues(el).join(' ')).toContain('can’t be published');
  });

  it('doesn’t draw an element placed inside itself', async () => {
    const spec = {
      root: 'a',
      elements: {
        a: { type: 'StrSection', props: {}, children: ['b'] },
        b: { type: 'StrSection', props: {}, children: ['a'] },
      },
    } as unknown as Spec;
    const el = await draw(spec);
    expect(issues(el).join(' ')).toContain('“a”');
  });

  it('leaves out only an element whose props its component can’t take (Q24 on #698)', async () => {
    components.StrPicky = {
      ...box('StrPicky'),
      properties: (props) => {
        if (typeof props.label !== 'string') throw new TypeError('label must be text');
        return { label: props.label };
      },
    };
    const spec = {
      root: 'page',
      elements: {
        page: { type: 'StrSection', props: {}, children: ['bad', 'title'] },
        bad: { type: 'StrPicky', props: { label: 42 } },
        title: { type: 'StrText', props: { label: 'Title' } },
      },
    } as unknown as Spec;
    const el = await draw(spec);
    expect(issues(el).join(' ')).toContain('“bad” can’t be shown here: label must be text');
    expect(fields(el).map((f) => f.label)).toEqual(['Title']);
    delete components.StrPicky;
  });

  it('says when an element type has no component', async () => {
    const spec = { root: 'x', elements: { x: { type: 'StrNothing', props: {} } } } as Spec;
    const el = await draw(spec);
    expect(issues(el).join(' ')).toContain('StrNothing');
  });
});

describe('<str-render>: a post’s start', () => {
  const spec = {
    root: 'post',
    elements: {
      post: { type: 'StrPost', props: {}, children: ['tags', 'title'] },
      tags: { type: 'StrText', props: { schema: { default: ['test'] } }, children: [] },
      title: { type: 'StrText', props: {}, children: [] },
    },
  } as unknown as Spec;

  it('starts a field at its schema’s default while composing (format 2’s defaultValue)', async () => {
    const el = await draw(spec);
    expect(el.runtime?.store.get('/post')).toEqual({ tags: ['test'], title: null });
  });

  it('starts every field empty when viewing: the values come from the events', async () => {
    const el = await draw(spec, { host: { mode: 'view' } });
    expect(el.runtime?.store.get('/post')).toEqual({ tags: null, title: null });
  });
});
