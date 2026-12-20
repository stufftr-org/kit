// @vitest-environment happy-dom
// In embed, above every package: the review format's fields come from domain packages (#698)

import { afterEach, describe, expect, it } from 'vitest';
import '@stufftr/render/renderComponents';
import '@stufftr/web/components';
import '@stufftr/web/dashboard-composer';
import type { StrDashboardComposer } from '@stufftr/web/dashboard-composer';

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

const pubkey = 'b'.repeat(64);
async function open(text: string) {
  const el = document.createElement('str-dashboard-composer') as StrDashboardComposer;
  el.pubkey = pubkey;
  document.body.append(el);
  await el.updateComplete;
  el._setText(text);
  await el.checked;
  await el.updateComplete;
  return { el };
}
afterEach(() => document.body.replaceChildren());

describe('<str-dashboard-composer> with a post type (#697)', () => {
  it('changes a field of a manifest and draws its form', async () => {
    const { reviewManifest } = await import('@stufftr/test-fixtures/formatExamples');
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
    await typeProp(editor, 'label', 'Score');
    await el.checked;
    const written = JSON.parse(el._text);
    expect(written.body[0].spec.elements.rating.props.label).toBe('Score');
    // The contract stays inline, as it was written
    expect(written.body[0].spec.elements.rating.props.mapTo).toEqual(
      reviewManifest.body[0]?.spec.elements.rating?.props?.mapTo
    );
  });
});
