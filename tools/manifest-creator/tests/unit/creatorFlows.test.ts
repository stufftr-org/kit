// @vitest-environment happy-dom
/**
 * The creator's main flows (#697) in its editor, `<str-dashboard-composer>`: create a post type,
 * add fields, add sections (StrFeed, StrGallery, StrAgenda, StrAggregate), publish. Each step
 * goes through the editor's own controls, and what's published loads back as the same post type.
 */
import '@stufftr/render/web';
import '@stufftr/render/web/dashboard-composer';
import '@stufftr/web/built-in-fields';
import '@stufftr/web/components';
import '@stufftr/calendar/components';
import '@stufftr/plugin-stars/stub';
import { eventToEnvelope } from '@stufftr/manifest/envelopeNostr';
import { loadForRender } from '@stufftr/render';
import type { StrDashboardComposer } from '@stufftr/render/web/dashboard-composer';
import { afterEach, describe, expect, it } from 'vitest';
import { exampleByRef, NEW_POST_TYPE } from '../../lib/examples';

type Updating = HTMLElement & { updateComplete: Promise<unknown> };

async function open() {
  const composer = document.createElement('str-dashboard-composer') as StrDashboardComposer;
  composer.pubkey = 'b'.repeat(64);
  composer.resolve = async (ref) => exampleByRef(ref);
  document.body.append(composer);
  composer.manifest = structuredClone(NEW_POST_TYPE);
  await composer.updateComplete;
  await composer.checked;
  await composer.updateComplete;
  const editor = composer.shadowRoot?.querySelector('str-spec-editor') as Updating;
  await editor.updateComplete;
  return { composer, editor };
}

const written = (composer: StrDashboardComposer) => JSON.parse(composer._text);

/** Picks an element in the editor's tree */
async function pick(editor: Updating, id: string) {
  const button = [
    ...(editor.shadowRoot?.querySelectorAll<HTMLButtonElement>('button.pick') ?? []),
  ].find((b) => b.textContent?.trim().startsWith(id));
  if (!button) throw new Error(`No ${id} in the tree`);
  button.click();
  await editor.updateComplete;
}

/** Adds an element of a type to the picked one with the editor's add form */
async function add(composer: StrDashboardComposer, editor: Updating, type: string, id: string) {
  const root = editor.shadowRoot as ShadowRoot;
  const select = root.querySelector<HTMLSelectElement>('#add-type');
  const name = root.querySelector<HTMLInputElement>('#add-id');
  if (!select || !name) throw new Error('No add form');
  select.value = type;
  select.dispatchEvent(new Event('change'));
  name.value = id;
  name.dispatchEvent(new Event('input'));
  name.dispatchEvent(new Event('change'));
  await editor.updateComplete;
  const form = root.querySelector<HTMLFormElement>('form.add');
  form?.dispatchEvent(new Event('submit', { cancelable: true }));
  await editor.updateComplete;
  await composer.checked;
  await composer.updateComplete;
}

afterEach(() => document.body.replaceChildren());

describe('the creator’s flows (#697)', () => {
  it('creates a post type, adds a field and sections, and publishes it', async () => {
    const { composer, editor } = await open();
    // Create a post type: the new one has a post with a text field and no problems
    expect(composer._checked.issues.filter((i) => i.severity === 'fatal')).toEqual([]);

    // Add a field to the post
    await pick(editor, 'post');
    await add(composer, editor, 'StrStars', 'rating');
    const spec = () => written(composer).body[0].spec;
    expect(spec().elements.post.children).toEqual(['text', 'rating']);
    // A new field starts as one: its plugin's value type, and `mapTo` to fill
    expect(spec().elements.rating).toMatchObject({
      type: 'StrStars',
      props: { type: 'number', mapTo: [] },
    });

    // Add sections: each list beside the post's fields
    await pick(editor, 'post');
    for (const [type, id] of [
      ['StrFeed', 'reviews'],
      ['StrGallery', 'photos'],
      ['StrAgenda', 'events'],
      ['StrAggregate', 'numbers'],
    ] as const) {
      await add(composer, editor, type, id);
      await pick(editor, 'post');
    }
    expect(spec().elements.post.children).toEqual([
      'text',
      'rating',
      'reviews',
      'photos',
      'events',
      'numbers',
    ]);

    // Publish: the manifest event, loaded back, is the same post type
    const button = composer.shadowRoot?.querySelector<HTMLButtonElement>('[part~=primary]');
    const sent = new Promise<CustomEvent>((done) =>
      composer.addEventListener('str-post-submit', (e) => done(e as CustomEvent))
    );
    button?.click();
    const { event } = (await sent).detail;
    const back = eventToEnvelope({ ...event, id: 'x', sig: 'y' });
    const loaded = await loadForRender(back);
    expect(loaded.post?.id).toBe('my-post-type');
    expect(loaded.post?.fields.map((field) => field.id)).toEqual(['text', 'rating']);
    expect(Object.keys(loaded.spec?.elements ?? {})).toEqual(
      expect.arrayContaining(['reviews', 'photos', 'events', 'numbers'])
    );
  });
});
