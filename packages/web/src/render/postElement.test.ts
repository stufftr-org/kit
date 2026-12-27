// @vitest-environment happy-dom

import { loadEnvelope } from '@stufftr/manifest/envelopeLoader';
import { registerManifestAt } from '@stufftr/manifest/lookup';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import type { PublishOutcome, PublishRequest } from '@stufftr/posts';
import type { RenderComponent } from '@stufftr/render/components';
import type { Spec } from '@stufftr/render/specTypes';
import type { SignedEvent } from '@stufftr/signer';
import { gigManifest, reviewManifest } from '@stufftr/test-fixtures/formatExamples';
import { describe, expect, it, vi } from 'vitest';
import './postElement';
import type { StrPost } from './postElement';
import './renderElement';
import { POST_PUBLISHED_EVENT } from './postEvents';
import type { StrRender } from './renderElement';

/** A test field: `.value`, `.field`, `.errors`, `str-value-changed` with `{ value }` */
class PostTestField extends HTMLElement {
  value: unknown;
  field?: { id: string; input?: { fields?: unknown[] } };
  errors?: readonly string[];
  type(value: unknown): void {
    this.value = value;
    this.dispatchEvent(new CustomEvent('str-value-changed', { detail: { value } }));
  }
}
customElements.define('post-test-field', PostTestField);

const field = (type: string): RenderComponent => ({
  type,
  tagName: () => 'post-test-field',
  props: ['label', 'value', 'checks', 'schema', 'mapTo', 'required', 'options'],
  slots: [],
  field: true,
  events: { value: 'str-value-changed', change: 'str-value-changed' },
  properties: (props, ctx) => ({
    value: props.value,
    ...(ctx.field ? { field: ctx.field } : {}),
    ...(ctx.errors ? { errors: ctx.errors } : {}),
  }),
});
const components: Record<string, RenderComponent> = {
  StrPost: {
    type: 'StrPost',
    tagName: () => 'str-post',
    props: ['rules', 'output', 'postType', 'address', 'hideFields'],
    slots: ['default'],
    scope: 'post',
    events: { submit: 'str-post-submit' },
    properties: (props, ctx) => ({ ...props, mode: ctx.mode }),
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

const loaded = (manifest: unknown) => {
  const result = loadEnvelope(JSON.parse(JSON.stringify(manifest)));
  return {
    spec: result.envelope?.body[0]?.spec as unknown as Spec,
    post: result.post as NostrPostManifest,
    output: result.output,
  };
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

async function draw(
  manifest: unknown,
  publisher: (request: PublishRequest) => Promise<PublishOutcome>,
  mode = 'compose'
) {
  const { spec, post, output } = loaded(manifest);
  const el = document.createElement('str-render');
  el.components = (type) => components[type];
  el.spec = spec;
  el.post = post;
  if (output) el.output = output;
  el.publisher = publisher;
  el.host = { mode: mode as 'compose' };
  document.body.append(el);
  await el.updateComplete;
  await settle();
  await el.updateComplete;
  return el;
}

const fieldOf = (el: StrRender, id: string) => {
  const fields = [...(el.shadowRoot?.querySelectorAll('post-test-field') ?? [])] as PostTestField[];
  return fields.find((f) => f.field?.id === id);
};
const postOf = (el: StrRender) => el.shadowRoot?.querySelector('str-post') as StrPost;
const press = async (el: StrRender) => {
  const post = postOf(el);
  await post.updateComplete;
  const button = post.shadowRoot?.querySelector('button');
  if (!button) throw new Error('no Publish button');
  button.click();
  await settle();
  await el.updateComplete;
  await post.updateComplete;
};

describe('<str-post> in <str-render>', () => {
  it('gives fields the loader’s field list and publishes their values on submit', async () => {
    // One event published: StrPost says "Published." (none: "Done!", a format without kinds)
    const event = {
      id: 'e',
      pubkey: 'p',
      sig: 's',
      kind: 30078,
      created_at: 1,
      content: '',
      tags: [],
    };
    const publisher = vi.fn(
      async (_request: PublishRequest): Promise<PublishOutcome> => ({
        events: [event],
        afterPublishErrors: [],
      })
    );
    const el = await draw(reviewManifest, publisher);
    expect(fieldOf(el, 'rating')?.field).toMatchObject({
      id: 'rating',
      uiPlugin: 'stars',
      type: 'number',
    });
    const published = vi.fn();
    el.addEventListener(POST_PUBLISHED_EVENT, published);

    fieldOf(el, 'venue')?.type(['30818:x:garage']);
    fieldOf(el, 'rating')?.type(4);
    await el.updateComplete;
    await press(el);

    expect(publisher).toHaveBeenCalledTimes(1);
    const request = publisher.mock.calls[0]?.[0];
    expect(request?.values).toEqual({ venue: ['30818:x:garage'], rating: 4 });
    expect(request?.post.id).toBe('venue-review');
    expect(request?.output).toEqual({ events: [{ kind: 30078, requiredTags: ['d', 'a'] }] });
    expect(published).toHaveBeenCalledTimes(1);
    expect(postOf(el).shadowRoot?.textContent).toContain('Published.');
  });

  it('refuses at the post when a hidden required field has no value (Q22)', async () => {
    const publisher = vi.fn(
      async (): Promise<PublishOutcome> => ({ events: [], afterPublishErrors: [] })
    );
    const hiding = JSON.parse(JSON.stringify(reviewManifest));
    const elements = hiding.body[0].spec.elements;
    const postId = Object.keys(elements).find((id) => elements[id].type === 'StrPost') as string;
    elements[postId].props.hideFields = ['rating'];
    const el = await draw(hiding, publisher);
    fieldOf(el, 'venue')?.type(['30818:x:garage']);
    await el.updateComplete;
    await press(el);
    expect(publisher).not.toHaveBeenCalled();
    expect(postOf(el).shadowRoot?.textContent).toContain(
      'Rating is required but hidden and has no value.'
    );
  });

  it('asks the author when a check before publishing couldn’t tell (Q23)', async () => {
    let answered: boolean | undefined;
    const publisher = vi.fn(async (request: PublishRequest): Promise<PublishOutcome> => {
      answered = await request.confirmUnchecked?.(['A relay didn’t answer.']);
      return { refused: { errors: {}, message: 'Not published.' } };
    });
    const el = await draw(reviewManifest, publisher);
    fieldOf(el, 'venue')?.type(['30818:x:garage']);
    fieldOf(el, 'rating')?.type(4);
    await el.updateComplete;
    const pressed = press(el);
    await settle();
    await el.updateComplete;
    const dialog = el.shadowRoot?.querySelector('str-confirm-dialog');
    expect(dialog?.message).toContain('A relay didn’t answer.');
    const buttons = [...(dialog?.shadowRoot?.querySelectorAll('button') ?? [])];
    buttons.find((b) => b.textContent?.includes('Publish anyway'))?.click();
    await pressed;
    await settle();
    expect(answered).toBe(true);
    expect(el.shadowRoot?.querySelector('str-confirm-dialog')).toBeNull();
  });

  it('asks about posts that may be the same one, unless the page turned it off (#956)', async () => {
    const asks: boolean[] = [];
    const publisher = async (request: PublishRequest): Promise<PublishOutcome> => {
      asks.push(!!request.confirmSimilar);
      return { events: [], afterPublishErrors: [] };
    };
    for (const off of [false, true]) {
      document.body.toggleAttribute('no-similar', off);
      const el = await draw(reviewManifest, publisher);
      fieldOf(el, 'venue')?.type(['30818:x:garage']);
      fieldOf(el, 'rating')?.type(4);
      await el.updateComplete;
      await press(el);
      await settle();
    }
    document.body.removeAttribute('no-similar');
    // The post's own property
    const el = await draw(reviewManifest, publisher);
    const post = el.shadowRoot?.querySelector('str-post');
    Object.assign(post as object, { noSimilar: true });
    fieldOf(el, 'venue')?.type(['30818:x:garage']);
    fieldOf(el, 'rating')?.type(4);
    await el.updateComplete;
    await press(el);
    await settle();
    expect(asks).toEqual([true, false, false]);
  });

  it('signs what the publish question showed: changed meanwhile, it asks again (review on #705)', async () => {
    const requests: PublishRequest[] = [];
    const el = await draw(reviewManifest, async (request) => {
      requests.push(request);
      return { events: [], afterPublishErrors: [] };
    });
    const dialog = () => el.shadowRoot?.querySelector('str-confirm-dialog');
    const shown = () => dialog()?.querySelector('pre')?.textContent ?? '';
    const answer = async (event: string) => {
      dialog()?.dispatchEvent(new CustomEvent(event));
      await settle();
      await el.updateComplete;
    };
    fieldOf(el, 'venue')?.type(['30818:x:garage']);
    el.runtime?.set('/post/rating', 3);
    // A control of the spec's own, not the post's Publish
    const pressed = el.runtime?.execute({ action: 'publish' }, undefined, 'press');
    await settle();
    await el.updateComplete;
    expect(shown()).toMatch(/rating\W+3\b/);
    // The page's own data comes while the question is open
    el.runtime?.set('/post/rating', 5);
    await answer('str-confirm');
    expect(requests).toEqual([]);
    expect(dialog()?.message).toContain('changed');
    expect(shown()).toMatch(/rating\W+5\b/);
    await answer('str-confirm');
    await pressed;
    expect(requests.map((r) => r.values.rating)).toEqual([5]);
  });

  it('checks a rule at its field before publishing', async () => {
    const publisher = vi.fn(
      async (): Promise<PublishOutcome> => ({ events: [], afterPublishErrors: [] })
    );
    const el = await draw(reviewManifest, publisher);
    fieldOf(el, 'rating')?.type(1);
    fieldOf(el, 'text')?.type('meh');
    await el.updateComplete;
    // A low rating with text: the rule holds
    await press(el);
    expect(publisher).toHaveBeenCalledTimes(1);
    expect(fieldOf(el, 'text')?.errors).toBeUndefined();
  });

  it('shows a rule that doesn’t hold at its field, with the rule’s message, and doesn’t publish', async () => {
    const manifest = JSON.parse(JSON.stringify(reviewManifest));
    manifest.rules[0].check = { '>': [{ var: 'rating' }, 2] };
    const publisher = vi.fn(
      async (): Promise<PublishOutcome> => ({ events: [], afterPublishErrors: [] })
    );
    const el = await draw(manifest, publisher);
    fieldOf(el, 'rating')?.type(1);
    fieldOf(el, 'text')?.type('meh');
    await el.updateComplete;
    await press(el);
    expect(publisher).not.toHaveBeenCalled();
    expect(fieldOf(el, 'text')?.errors).toEqual(['Say why, for a low rating']);
  });

  it('shows a rule at its field while that field is empty', async () => {
    const publisher = vi.fn(
      async (): Promise<PublishOutcome> => ({ events: [], afterPublishErrors: [] })
    );
    const el = await draw(reviewManifest, publisher);
    fieldOf(el, 'rating')?.type(1);
    await el.updateComplete;
    await press(el);
    expect(publisher).not.toHaveBeenCalled();
    expect(fieldOf(el, 'text')?.errors).toEqual(['Say why, for a low rating']);
  });

  it('shows what publishing refused at the fields', async () => {
    const publisher = vi.fn(
      async (): Promise<PublishOutcome> => ({
        refused: { errors: { rating: 'Pick 1 to 5' }, message: 'Not yet' },
      })
    );
    const el = await draw(reviewManifest, publisher);
    fieldOf(el, 'rating')?.type(4);
    await el.updateComplete;
    await press(el);
    await el.updateComplete;
    expect(fieldOf(el, 'rating')?.errors).toEqual(['Pick 1 to 5']);
    expect(postOf(el).shadowRoot?.textContent).toContain('Not yet');
  });

  it('says at the post what publishing refused, when no field can show it (#830)', async () => {
    const refusals: { errors: Record<string, string>; says: string }[] = [
      { errors: { __other: 'Unknown field' }, says: 'Unknown field' },
      { errors: { rating: 'Pick 1 to 5' }, says: 'Check the marked fields.' },
      { errors: {}, says: 'Not published.' },
    ];
    for (const { errors, says } of refusals) {
      const el = await draw(reviewManifest, async () => ({ refused: { errors } }));
      fieldOf(el, 'rating')?.type(4);
      await el.updateComplete;
      await press(el);
      await el.updateComplete;
      expect(postOf(el).shadowRoot?.textContent).toContain(says);
    }
  });

  it('gives a group its rows from the field list', async () => {
    const el = await draw(gigManifest, async () => ({ events: [], afterPublishErrors: [] }));
    expect(fieldOf(el, 'lineup')?.field?.input?.fields).toHaveLength(2);
    // A group draws its rows itself: its children aren't drawn by the renderer
    expect(fieldOf(el, 'band')).toBeUndefined();
  });

  it('has no Publish button in view mode', async () => {
    const el = await draw(
      reviewManifest,
      async () => ({ events: [], afterPublishErrors: [] }),
      'view'
    );
    await postOf(el).updateComplete;
    expect(postOf(el).mode).toBe('view');
    expect(postOf(el).shadowRoot?.querySelector('button')).toBeNull();
  });
});

describe('<str-post> with an address: an entity page (#698)', () => {
  const pk = 'b'.repeat(64);
  const version = (created_at: number, rating: number): SignedEvent => ({
    id: String(created_at).padStart(64, '0'),
    pubkey: pk,
    sig: 's',
    kind: 30078,
    created_at,
    content: JSON.stringify({ rating }),
    tags: [
      ['d', 'review-1'],
      ['l', 'venue-review-page', 'stufftr'],
    ],
  });

  const page = async (props: Partial<StrPost>) => {
    const el = document.createElement('str-post');
    Object.assign(el, { mode: 'view', ...props });
    document.body.append(el);
    // Until the page has loaded (the renderer and the page load on first use) and is drawn
    await vi.waitFor(
      () => expect((el as unknown as { _page?: unknown })._page).not.toBeUndefined(),
      { timeout: 5000 }
    );
    await el.updateComplete;
    return el;
  };

  it("draws its post type with the newest version's values and the page as /host/event", async () => {
    const unregister = registerManifestAt('venue-review-page', reviewManifest);
    // The post type the event names (its label), the post's versions as the app has them
    const el = await page({ events: [version(1, 2), version(2, 5)] });
    const render = await vi.waitFor(() => {
      const drawn = el.shadowRoot?.querySelector('str-render');
      if (!drawn) throw new Error('not drawn yet');
      return drawn;
    });
    expect(render.state).toEqual({ post: { rating: 5 } });
    expect(render.host).toEqual({
      mode: 'view',
      event: {
        address: `30078:${pk}:review-1`,
        id: version(2, 5).id,
        links: [`30078:${pk}:review-1`],
      },
    });
    expect(render.spec?.root).toBe('post');
    // Its lists' "Add" goes through the page's <str-compose-linked>
    expect(render.closest('str-compose-linked')).not.toBeNull();
    unregister();
  });

  it('editing a version: the page is /host/event; its kind’s reader gives the values (review 6471350205)', async () => {
    const { registerKindReader } = await import('@stufftr/plugins/kindReaders');
    const unregister = registerManifestAt('venue-review-page', reviewManifest);
    const unread = registerKindReader({
      id: 'test-reader',
      kinds: [30078],
      values: (event) => ({ rating: JSON.parse(event.content).rating + 100 }),
    });
    const el = document.createElement('str-post');
    Object.assign(el, { mode: 'edit', postType: 'venue-review-page', event: version(2, 5) });
    document.body.append(el);
    const drawn = () => el.shadowRoot?.querySelector('str-render') as StrRender | null;
    await vi.waitFor(() => expect(drawn()).toBeTruthy(), { timeout: 5000 });
    await el.updateComplete;
    expect(drawn()?.host).toMatchObject({
      mode: 'edit',
      event: { address: `30078:${pk}:review-1`, id: version(2, 5).id },
    });
    expect(drawn()?.state).toEqual({ post: { rating: 105 } });
    // Another version picked: its values, once the app's are cleared
    Object.assign(el, { values: { rating: 1 } });
    await el.updateComplete;
    expect(drawn()?.state).toEqual({ post: { rating: 1 } });
    Object.assign(el, { values: undefined, event: version(3, 4) });
    await el.updateComplete;
    expect(drawn()?.state).toEqual({ post: { rating: 104 } });
    expect(drawn()?.host?.event?.id).toBe(version(3, 4).id);
    el.remove();
    unread();
    unregister();
  });

  it('says so when the post is not found, and tells the page around it', async () => {
    const found: boolean[] = [];
    const heard = (e: Event) => found.push((e as CustomEvent<{ found: boolean }>).detail.found);
    document.addEventListener('str-post-loaded', heard, true);
    const el = await page({ events: [] });
    document.removeEventListener('str-post-loaded', heard, true);
    expect(found).toEqual([false]);
    await vi.waitFor(() =>
      expect(el.shadowRoot?.querySelector('[part="error"]')?.textContent).toContain(
        'This post couldn’t be loaded.'
      )
    );
  });
});

describe('<str-post> standards warnings', () => {
  it('shows none by default: only the post type’s writer can act on them (#691 round 8)', async () => {
    const form = document.createElement('str-post') as StrPost;
    form.mode = 'compose';
    form.append(document.createElement('span'));
    document.body.append(form);
    form.standardsWarnings = [{ code: 'standard-tag', at: 'venue', nip: 'NIP-10' }];
    await form.updateComplete;
    expect(form.shadowRoot?.querySelector('.str-warning')).toBeNull();
    form.remove();
  });

  it('on the post around it: the post drawn inside shows them, also when it is turned on later (review 6482859972)', async () => {
    const unregister = registerManifestAt('standards-type', {
      $schema: 'stufftr:manifest@0.1.0',
      id: 'standards-type',
      version: '1.0.0',
      body: [
        {
          format: 'json-render@0.24',
          spec: {
            root: 'post',
            elements: {
              post: { type: 'StrPost', props: {}, children: ['text'] },
              text: {
                type: 'StrText',
                props: { type: 'string', mapTo: [{ kind: 1, target: 'tag', tagName: 'venue' }] },
                children: [],
              },
            },
          },
        },
      ],
    });
    const outer = document.createElement('str-post') as StrPost;
    outer.mode = 'compose';
    outer.postType = 'standards-type';
    outer.values = { text: 'here' };
    document.body.append(outer);
    const render = () => outer.shadowRoot?.querySelector('str-render') as StrRender | null;
    await vi.waitFor(() => expect(render()?.runtime).toBeDefined());
    const inner = () => render()?.shadowRoot?.querySelector('str-post') as StrPost | null;
    await vi.waitFor(() => expect(inner()).toBeTruthy());
    const listed = () => inner()?.shadowRoot?.querySelectorAll('.str-warning li').length;
    expect(listed()).toBe(0);
    outer.standards = true;
    await vi.waitFor(() => expect(listed()).toBe(1));
    render()?.runtime?.set('/post/text', '');
    await vi.waitFor(() => expect(listed()).toBe(0));
    outer.remove();
    unregister();
  });

  it('with `standards`, lists what the values would publish that the NIPs don’t define, above Publish', async () => {
    const form = document.createElement('str-post') as StrPost;
    form.mode = 'compose';
    form.standards = true;
    // A field placed inside (an empty one composes a note)
    form.append(document.createElement('span'));
    document.body.append(form);
    form.standardsWarnings = [{ code: 'standard-tag', at: 'venue', nip: 'NIP-10' }];
    await form.updateComplete;
    const items = [...(form.shadowRoot?.querySelectorAll('.str-warning li') ?? [])];
    expect(items.map((li) => li.textContent?.trim())).toEqual([
      'Not standard Nostr (NIP-10): the tag “venue”, which this kind doesn’t define',
    ]);
    form.remove();
  });
});
