// @vitest-environment happy-dom

import { registerManifestAt } from '@stufftr/manifest/lookup';
import type { PublishRequest } from '@stufftr/posts';
import type { StrSegmented } from '@stufftr/ui/web/segmented';
import { describe, expect, it, vi } from 'vitest';
import { setComposerDefaults } from '../composerDefaults';
import type { StrFieldFrame } from './fieldFrame';
import { toggleJson, unsignedEvents } from './postJson';
import { drawingRender, postValuesOf } from './postsAround';
import './postElement';
import '../builtInFields';
import './renderLoaders';
import type { StrPost } from './postElement';
import type { StrRender } from './renderElement';

// The plain Publish button, without ▾'s options
setComposerDefaults({ drafts: false });

const requests: PublishRequest[] = [];
vi.mock('@stufftr/posts', async (original) => ({
  ...(await original<typeof import('@stufftr/posts')>()),
  publishPost: async (request: PublishRequest) => {
    requests.push(request);
    return { events: [], afterPublishErrors: [] };
  },
  signedInPubkey: async () => 'b'.repeat(64),
}));

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const TWO_FORMATS = {
  $schema: 'stufftr:manifest@0.1.0',
  id: 'two-formats',
  version: '1.0.0',
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'post',
        elements: {
          post: {
            type: 'StrPost',
            props: {
              publishFormats: [
                { id: 'note', label: 'Note', kinds: [1], default: true },
                { id: 'app', label: 'App data', kinds: [30078] },
              ],
            },
            children: ['text'],
          },
          text: {
            type: 'StrTextarea',
            props: {
              label: 'Text',
              type: 'string',
              mapTo: [
                { kind: 1, target: 'content' },
                { kind: 30078, target: 'content', path: 'text' },
              ],
            },
            children: [],
          },
        },
      },
    },
  ],
};

async function drawn(props: Partial<StrPost>) {
  const el = document.createElement('str-post');
  Object.assign(el, props);
  document.body.append(el);
  const inner = () =>
    (el.shadowRoot?.querySelector('str-render') as StrRender | null)?.shadowRoot?.querySelector(
      'str-post'
    ) as StrPost | null;
  // By time, not ticks: the first draw loads its parts, slower on a slow machine
  const until = Date.now() + 5000;
  while (Date.now() < until && !inner()?.shadowRoot?.querySelector('button.str-filled')) {
    await new Promise((resolve) => setTimeout(resolve, 10));
    await el.updateComplete;
  }
  return { el, inner: inner() };
}

describe('StrPost’s parts from the composer (#698, Q14)', () => {
  it('picks the format to publish, the default first', async () => {
    const unregister = registerManifestAt('two-formats', TWO_FORMATS);
    requests.length = 0;
    const { el, inner } = await drawn({ mode: 'compose', postType: 'two-formats' });
    // Up to 4 formats: a row of buttons (#691 finding 8)
    const picker = inner?.shadowRoot?.querySelector('str-segmented') as StrSegmented;
    expect(picker.options.map((o) => o.value)).toEqual(['note', 'app']);
    expect(picker.value).toBe('note');
    await picker.updateComplete;
    [...(picker.shadowRoot?.querySelectorAll<HTMLButtonElement>('button') ?? [])][1]?.click();
    await inner?.updateComplete;
    inner?.shadowRoot?.querySelector<HTMLButtonElement>('button.str-filled')?.click();
    await vi.waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0]?.format).toBe('app');
    el.remove();
    unregister();
  });

  it('gives its fields the kinds of the format picked, or set around the post (#744)', async () => {
    const unregister = registerManifestAt('two-formats', TWO_FORMATS);
    for (const format of [undefined, 'app']) {
      const { el, inner } = await drawn({ mode: 'compose', postType: 'two-formats', format });
      const frame = inner?.querySelector('str-field-frame') as StrFieldFrame;
      await frame.updateComplete;
      expect(frame._at?.activeKinds).toEqual([format ? 30078 : 1]);
      const picker = inner?.shadowRoot?.querySelector('str-segmented') as StrSegmented;
      expect(picker.value).toBe(format ?? 'note');
      const other = format ? 'note' : 'app';
      picker.dispatchEvent(new CustomEvent('str-segmented-change', { detail: { value: other } }));
      await inner?.updateComplete;
      await frame.updateComplete;
      expect(frame._at?.activeKinds).toEqual([format ? 1 : 30078]);
      el.remove();
    }
    unregister();
  });

  it('shows the picker at the field that asks for it, else by Publish (#746)', async () => {
    const manifest = structuredClone(TWO_FORMATS);
    Object.assign(manifest.body[0]?.spec.elements.text.props ?? {}, { formatPicker: true });
    const unregister = registerManifestAt('two-formats', manifest);
    for (const hideFields of [undefined, ['text']]) {
      const { el, inner } = await drawn({ mode: 'compose', postType: 'two-formats', hideFields });
      const frame = inner?.querySelector('str-field-frame') as StrFieldFrame;
      await frame.updateComplete;
      const at = (host?: Element | null) =>
        host?.shadowRoot?.querySelector('str-segmented') as StrSegmented | null;
      expect([!!at(frame), !!at(inner)]).toEqual(hideFields ? [false, true] : [true, false]);
      const picker = at(frame);
      if (picker) {
        picker.dispatchEvent(new CustomEvent('str-segmented-change', { detail: { value: 'app' } }));
        await inner?.updateComplete;
        await frame.updateComplete;
        expect(at(frame)?.value).toBe('app');
        expect(frame._at?.activeKinds).toEqual([30078]);
      }
      el.remove();
    }
    unregister();
  });

  it("shows a field's warnings and asks before publishing with them (#560)", async () => {
    const unregister = registerManifestAt('two-formats', TWO_FORMATS);
    requests.length = 0;
    const { el, inner } = await drawn({ mode: 'compose', postType: 'two-formats' });
    const frame = inner?.querySelector('str-field-frame') as StrFieldFrame;
    const input = frame.shadowRoot?.querySelector('str-completing-textarea') as HTMLElement;
    input.dispatchEvent(
      new CustomEvent('str-field-issues', {
        detail: { warnings: ['Not standard Nostr'] },
        bubbles: true,
        composed: true,
      })
    );
    await frame.updateComplete;
    await inner?.updateComplete;
    expect(frame.shadowRoot?.querySelector('[part=warning]')?.textContent).toContain(
      'Not standard Nostr'
    );
    inner?.shadowRoot?.querySelector<HTMLButtonElement>('button.str-filled')?.click();
    await inner?.updateComplete;
    const dialog = inner?.shadowRoot?.querySelector('str-confirm-dialog') as HTMLElement & {
      open: boolean;
    };
    expect(dialog.open).toBe(true);
    for (let i = 0; i < 5; i++) await settle();
    expect(requests).toHaveLength(0);
    dialog.dispatchEvent(new CustomEvent('str-confirm'));
    await vi.waitFor(() => expect(requests).toHaveLength(1));
    el.remove();
    unregister();
  });

  it("refuses to publish while a field's input has errors (#560)", async () => {
    const unregister = registerManifestAt('two-formats', TWO_FORMATS);
    requests.length = 0;
    const { el, inner } = await drawn({ mode: 'compose', postType: 'two-formats' });
    const frame = inner?.querySelector('str-field-frame') as StrFieldFrame;
    frame.shadowRoot?.querySelector('str-completing-textarea')?.dispatchEvent(
      new CustomEvent('str-field-issues', {
        detail: { errors: ['The spec has no root'] },
        bubbles: true,
        composed: true,
      })
    );
    await frame.updateComplete;
    await inner?.updateComplete;
    expect(frame.shadowRoot?.querySelector('[part=error]')?.textContent).toBe(
      'The spec has no root'
    );
    inner?.shadowRoot?.querySelector<HTMLButtonElement>('button.str-filled')?.click();
    for (let i = 0; i < 5; i++) await settle();
    expect(requests).toHaveLength(0);
    expect(inner?.shadowRoot?.textContent).toContain('The spec has no root');
    el.remove();
    unregister();
  });

  it('restarts with values, at the top level and where a spec places it (review 6472229869)', async () => {
    const unregister = registerManifestAt('two-formats', TWO_FORMATS);
    const { el, inner } = await drawn({ mode: 'compose', postType: 'two-formats' });
    const top = el as StrPost;
    top.restart({ text: 'Top' });
    expect(postValuesOf(drawingRender(top))).toEqual({ text: 'Top' });
    inner?.restart({ text: 'Placed' });
    expect(postValuesOf(drawingRender(top))).toEqual({ text: 'Placed' });
    top.restart();
    expect(postValuesOf(drawingRender(top))).toEqual({});
    el.remove();
    unregister();
  });

  it('switches to its values as JSON and back, the JSON filling the form (#560)', async () => {
    const unregister = registerManifestAt('two-formats', TWO_FORMATS);
    const { el, inner } = await drawn({ mode: 'compose', postType: 'two-formats' });
    const post = inner as StrPost;
    toggleJson(post);
    await post.updateComplete;
    const area = post.shadowRoot?.querySelector('.post-json textarea') as HTMLTextAreaElement;
    expect(JSON.parse(area.value)).toEqual({});
    expect(post.shadowRoot?.querySelector('slot')?.hidden).toBe(true);
    area.value = '{ "text": "Hello" }';
    area.dispatchEvent(new Event('input'));
    await post.updateComplete;
    expect(postValuesOf(drawingRender(post))).toEqual({ text: 'Hello' });
    area.value = '{ "text": ';
    area.dispatchEvent(new Event('input'));
    await post.updateComplete;
    expect(post.shadowRoot?.querySelector('.post-json [part=error]')?.textContent).toContain(
      'Not a JSON object'
    );
    // The values change from outside (e.g. Migrate): the text and its problem follow (#705)
    drawingRender(post)?.runtime?.set('/post', { text: 'Migrated' });
    post.requestUpdate();
    await post.updateComplete;
    expect(JSON.parse(area.value)).toEqual({ text: 'Migrated' });
    expect(post.shadowRoot?.querySelector('.post-json [part=error]')).toBeNull();
    toggleJson(post);
    await post.updateComplete;
    expect(post.shadowRoot?.querySelector('.post-json')).toBeNull();
    el.remove();
    unregister();
  });

  it('reads a pasted event of the post type, and names keys that aren’t fields (#691, round 7)', async () => {
    const unregister = registerManifestAt('two-formats', TWO_FORMATS);
    const { el, inner } = await drawn({ mode: 'compose', postType: 'two-formats' });
    const post = inner as StrPost;
    toggleJson(post);
    await post.updateComplete;
    const area = post.shadowRoot?.querySelector('.post-json textarea') as HTMLTextAreaElement;
    const paste = async (json: unknown) => {
      area.value = JSON.stringify(json);
      area.dispatchEvent(new Event('input'));
      await post.updateComplete;
      return post.shadowRoot?.querySelector('.post-json [part=error]')?.textContent ?? '';
    };
    // The venue review event from #691 (kind 1)
    const event = {
      id: '2a690c533a03ffbb194aad1ae8eb8d2b9babb59681d131b9061fb54978e5f99f',
      pubkey: '6a19c89b2694b307aae6dc40256264071a47bdad89d8ddae6d1ab7139a94015d',
      created_at: 1775058776,
      kind: 1,
      tags: [
        ['rating', '5/5'],
        ['g', 'u2fkce'],
      ],
      content: 'great little craft beer pub',
      sig: 'f6b8',
    };
    expect(await paste(event)).toBe('');
    expect(postValuesOf(drawingRender(post))).toEqual({ text: 'great little craft beer pub' });
    // Read once: the text shows the values it gave, not the event (review 6471350205)
    await post.updateComplete;
    expect(JSON.parse(area.value)).toEqual({ text: 'great little craft beer pub' });
    // Another kind: its own post type is looked for first (#942)
    await paste({ ...event, kind: 7 });
    const said = () => post.shadowRoot?.querySelector('.post-json [part=error]')?.textContent;
    await vi.waitFor(() => expect(said()).toContain('kind 7'));
    expect(postValuesOf(drawingRender(post))).toEqual({ text: 'great little craft beer pub' });
    expect(await paste({ text: 'Hi', tags: [['t', 'x']] })).toContain('left out: tags');
    expect(postValuesOf(drawingRender(post))).toEqual({ text: 'Hi' });
    // Keys left out are a note: the values' own errors still show (review 6471350205)
    const runtime = drawingRender(post)?.runtime as { validateAll?: unknown } | undefined;
    if (runtime) runtime.validateAll = () => ({ errors: { '/post/text': ['Too short'] } });
    expect(await paste({ text: 'H', tags: [] })).toContain('left out: tags');
    expect(post.shadowRoot?.querySelector('.post-json')?.textContent).toContain('text: Too short');
    el.remove();
    unregister();
  });

  it('gives the events it would publish, unsigned, for the menu (#560)', async () => {
    const unregister = registerManifestAt('two-formats', TWO_FORMATS);
    const { el, inner } = await drawn({ mode: 'compose', postType: 'two-formats' });
    const post = inner as StrPost;
    drawingRender(post)?.runtime?.set('/post', { text: 'Hello' });
    const found = unsignedEvents(post);
    expect('events' in found && found.events.map((e) => [e.kind, e.content])).toEqual([
      [1, 'Hello'],
    ]);
    el.remove();
    unregister();
  });

  it('draws a post type given as written, and again when it changes (#560)', async () => {
    const { el, inner } = await drawn({ mode: 'compose', manifest: TWO_FORMATS });
    expect(el.postType).toMatch(/^str-post-manifest-/);
    expect(inner?.shadowRoot?.querySelector('str-segmented')).not.toBeNull();
    const first = el.postType;
    el.manifest = { ...TWO_FORMATS, version: '1.0.1' };
    await vi.waitFor(() => expect(el.postType).not.toBe(first));
    el.remove();
  });

  it('leaves the picker out with hideParts "format" (Q19)', async () => {
    const unregister = registerManifestAt('two-formats', TWO_FORMATS);
    const { el, inner } = await drawn({
      mode: 'compose',
      postType: 'two-formats',
      hideParts: ['format'],
    });
    expect(inner?.shadowRoot?.querySelector('select')).toBeNull();
    el.remove();
    unregister();
  });

  it('shows the reply context whenever replyTo is set, unless hideParts has reply', async () => {
    const unregister = registerManifestAt('two-formats', TWO_FORMATS);
    const replyTo = { replyToEventId: 'e1', replyToPubkey: 'p1' };
    const shown = await drawn({ mode: 'compose', postType: 'two-formats', replyTo });
    const panel = shown.el.shadowRoot?.querySelector('.reply-target-panel');
    expect(panel).not.toBeNull();
    expect(panel?.querySelector<HTMLInputElement>('input')?.readOnly).toBe(true);
    shown.el.remove();
    const hidden = await drawn({
      mode: 'compose',
      postType: 'two-formats',
      replyTo,
      hideParts: ['reply'],
    });
    expect(hidden.el.shadowRoot?.querySelector('.reply-target-panel')).toBeNull();
    hidden.el.remove();
    unregister();
  });

  it('lets the author edit the reply context with replyTo.editable', async () => {
    const unregister = registerManifestAt('two-formats', TWO_FORMATS);
    const replyTo = { replyToEventId: 'e1', replyToPubkey: 'p1', editable: true };
    const { el } = await drawn({ mode: 'compose', postType: 'two-formats', replyTo });
    const inputs = [...(el.shadowRoot?.querySelectorAll('.reply-target-panel input') ?? [])];
    expect(inputs.map((input) => (input as HTMLInputElement).value)).toEqual(['e1', 'p1', '', '']);
    const root = inputs[2] as HTMLInputElement;
    root.value = 'r1';
    root.dispatchEvent(new Event('input'));
    expect((el as StrPost).replyTo).toEqual({ ...replyTo, rootEventId: 'r1' });
    el.remove();
    unregister();
  });

  it('leaves out an editable reply context in view mode', async () => {
    const unregister = registerManifestAt('two-formats', TWO_FORMATS);
    const replyTo = { replyToEventId: 'e1', replyToPubkey: 'p1', editable: true };
    const el = document.createElement('str-post') as StrPost;
    Object.assign(el, { mode: 'view', postType: 'two-formats', replyTo, values: { text: 'Hi' } });
    document.body.append(el);
    const until = Date.now() + 5000;
    while (Date.now() < until && !el.shadowRoot?.querySelector('str-render')) {
      await new Promise((resolve) => setTimeout(resolve, 10));
      await el.updateComplete;
    }
    expect(el.shadowRoot?.querySelector('str-render')).not.toBeNull();
    expect(el.shadowRoot?.querySelector('.reply-target-panel')).toBeNull();
    el.remove();
    unregister();
  });
});
