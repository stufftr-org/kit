// @vitest-environment happy-dom
// In embed, above every package: the review format's fields come from domain packages (#698)

import { afterEach, describe, expect, it } from 'vitest';
import '@stufftr/render/renderComponents';
import '@stufftr/web/components';
import type { Envelope } from '@stufftr/manifest/envelope';
import '@stufftr/plugin-spec/web';
import '@stufftr/web/built-in-fields';
import { editManifest } from '@stufftr/web/manifest-editor';
import type { StrPostForm } from '@stufftr/web/post';
import '@stufftr/web/render';

/** Types into a prop's native input in `<str-spec-editor>`'s props form (as web's test helper) */
type Updating = HTMLElement & { updateComplete: Promise<unknown> };

async function typeProp(editor: Updating, label: string, text: string): Promise<void> {
  const form = editor.shadowRoot?.querySelector('str-render.props-form') as Updating | null;
  if (!form) throw new Error('No props form');
  await form.updateComplete;
  const frames = [...(form.shadowRoot?.querySelectorAll('str-field-frame') ?? [])] as Updating[];
  const frame = frames.find(
    (f) =>
      (f as unknown as { field?: { metadata?: { label?: string } } }).field?.metadata?.label ===
      label
  );
  if (!frame) throw new Error(`No ${label} field`);
  await frame.updateComplete;
  const input = frame.shadowRoot?.querySelector<HTMLInputElement>('input');
  if (!input) throw new Error(`No input for ${label}`);
  input.value = text;
  input.dispatchEvent(new Event('change'));
  await editor.updateComplete;
}

/** The first element matching `selector`, through every shadow root under `root` */
function deep(root: Element | ShadowRoot, selector: string): Element | undefined {
  const found = root.querySelector(selector);
  if (found) return found;
  for (const el of root.querySelectorAll('*')) {
    const inner = el.shadowRoot ? deep(el.shadowRoot, selector) : undefined;
    if (inner) return inner;
  }
  return undefined;
}

afterEach(() => document.body.replaceChildren());

describe('a post type written as a post of the manifest form (#697, Q40.2 on #560)', () => {
  it('changes a field of a manifest and draws its form', async () => {
    const { reviewManifest } = await import('@stufftr/test-fixtures/formatExamples');
    await import('@stufftr/plugin-stars/stub');
    const post = document.createElement('str-post-form') as StrPostForm;
    await editManifest(post, reviewManifest as unknown as Envelope);
    document.body.append(post);
    const until = Date.now() + 5000;
    let editor: (HTMLElement & { updateComplete: Promise<unknown> }) | undefined;
    while (Date.now() < until && !editor?.shadowRoot?.querySelector('str-tree')) {
      await new Promise((resolve) => setTimeout(resolve, 10));
      editor = deep(document.body, 'str-spec-editor') as typeof editor;
    }
    if (!editor) throw new Error('No spec editor');
    const inner = editor.shadowRoot as ShadowRoot;
    inner
      .querySelector('str-tree')
      ?.dispatchEvent(new CustomEvent('str-select', { detail: { selected: 'rating' } }));
    await editor.updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 300));
    while (Date.now() < until && !inner.querySelector('str-render.props-form')) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    // What the body field's input sends (its post's state takes it in a browser)
    const sent: Envelope['body'][] = [];
    deep(document.body, 'str-spec-input')?.addEventListener('str-value-changed', (e) =>
      sent.push((e as CustomEvent<{ value: Envelope['body'] }>).detail.value)
    );
    await typeProp(editor, 'Label', 'Score');
    type Written = { elements: Record<string, { props: Record<string, unknown> }> };
    const spec = sent.at(-1)?.[0]?.spec as Written;
    expect(spec.elements.rating?.props.label).toBe('Score');
    // The contract stays inline, as it was written
    expect(spec.elements.rating?.props.mapTo).toEqual(
      reviewManifest.body[0]?.spec.elements.rating?.props?.mapTo
    );
  });
});
