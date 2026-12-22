// @vitest-environment happy-dom
/**
 * The creator's main flows (#697) in its editor, a post of the manifest form (Q40.2 on #560):
 * create a post type, add fields, add sections (StrFeed, StrGallery, StrAgenda, StrAggregate) in
 * its body's spec field, publish. Each step goes through the editor's own controls, and what
 * Publish sends loads back as the same post type.
 */
import '@stufftr/web/render';
import '@stufftr/web/built-in-fields';
import '@stufftr/plugin-spec/web';
import '@stufftr/web/components';
import '@stufftr/calendar/components';
import '@stufftr/plugin-stars/stub';
import type { Envelope } from '@stufftr/manifest/envelope';
import { eventToEnvelope } from '@stufftr/manifest/envelopeNostr';
import type { StrSpecInput } from '@stufftr/plugin-spec/web';
import { checkManifest } from '@stufftr/render';
import { manifestForm } from '@stufftr/render/manifestForm';
import { manifestPublisher } from '@stufftr/render/publishManifest';
import { afterEach, describe, expect, it } from 'vitest';
import { NEW_POST_TYPE } from '../../lib/examples';

type Updating = HTMLElement & { updateComplete: Promise<unknown> };

/** The body field's input on the new post type, and the bodies it sends */
async function open() {
  const { body, ...keys } = structuredClone(NEW_POST_TYPE) as Envelope;
  const input = document.createElement('str-spec-input') as StrSpecInput;
  const sent: Envelope['body'][] = [body];
  input.addEventListener('str-value-changed', (e) => {
    const value = (e as CustomEvent<{ value: Envelope['body'] }>).detail.value;
    sent.push(value);
    // As its post's state gives it back
    input.value = value;
  });
  input.formData = keys;
  input.value = body;
  document.body.append(input);
  await input.updateComplete;
  const editor = input.shadowRoot?.querySelector('str-spec-editor') as Updating;
  await editor.updateComplete;
  const written = (): Envelope => ({ ...keys, body: sent.at(-1) ?? [] }) as Envelope;
  return { input, editor, written };
}

/** Picks an element in the editor's tree */
async function pick(editor: Updating, id: string) {
  // As `<str-tree>` says the user picked it
  const tree = editor.shadowRoot?.querySelector('str-tree');
  if (!tree) throw new Error('No tree');
  tree.dispatchEvent(new CustomEvent('str-select', { detail: { selected: id } }));
  await editor.updateComplete;
}

/** Adds an element of a type to the picked one with the editor's add form */
async function add(input: Updating, editor: Updating, type: string, id: string) {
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
  await input.updateComplete;
}

afterEach(() => document.body.replaceChildren());

describe('the creator’s flows (#697)', () => {
  it('creates a post type, adds a field and sections, and publishes it', async () => {
    const { input, editor, written } = await open();
    // Create a post type: the new one has a post with a text field and no problems
    const checked = await checkManifest(written());
    expect(checked.issues.filter((i) => i.severity === 'fatal')).toEqual([]);

    // Add a field to the post
    await pick(editor, 'post');
    await add(input, editor, 'StrStars', 'rating');
    const spec = () =>
      written().body[0]?.spec as { elements: Record<string, { children?: string[] }> };
    expect(spec().elements.post?.children).toEqual(['text', 'rating']);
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
      await add(input, editor, type, id);
      await pick(editor, 'post');
    }
    expect(spec().elements.post?.children).toEqual([
      'text',
      'rating',
      'reviews',
      'photos',
      'events',
      'numbers',
    ]);

    // Publish: the event the manifest form's publisher sends, loaded back, is the same post type
    const { body, ...keys } = written();
    const form = manifestForm(keys);
    const made = manifestPublisher(form).unsigned({ values: { ...form.values, body } });
    if (!('events' in made)) throw new Error(made.problems.join(', '));
    const event = { ...made.events[0], pubkey: 'b'.repeat(64), created_at: 0 };
    const back = eventToEnvelope({ ...event, id: 'x', sig: 'y' } as never);
    const loaded = await checkManifest(back);
    expect(loaded.post?.id).toBe('my-post-type');
    expect(loaded.post?.fields.map((field) => field.id)).toEqual(['text', 'rating']);
    expect(Object.keys(loaded.spec?.elements ?? {})).toEqual(
      expect.arrayContaining(['reviews', 'photos', 'events', 'numbers'])
    );
  });
});
