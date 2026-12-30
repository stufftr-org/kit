// @vitest-environment happy-dom

import type { PostField } from '@stufftr/manifest/types';
import { registerAction, type ToolbarAction } from '@stufftr/plugins/actions';
import { registerField } from '@stufftr/plugins/fields';
import { nothing } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '../composerCompletion';
import '../fieldsElement';
import './fieldFrame';
import type { StrFieldFrame } from './fieldFrame';

afterEach(() => document.body.replaceChildren());

const rating: PostField = {
  id: 'rating',
  type: 'number',
  uiPlugin: '',
  mapTo: [],
  input: { step: 0.5, value: { schema: { type: 'number', minimum: 1, maximum: 5 } } },
};

async function frameOf(field: PostField) {
  const frame = document.createElement('str-field-frame') as StrFieldFrame;
  frame.field = field;
  document.body.append(frame);
  await frame.updateComplete;
  const values: unknown[] = [];
  frame.addEventListener('str-value-changed', (e) =>
    values.push((e as CustomEvent<{ value: unknown }>).detail.value)
  );
  const input = frame.shadowRoot?.querySelector('input') as HTMLInputElement;
  const type = (text: string) => {
    input.value = text;
    input.dispatchEvent(new Event('change'));
  };
  return { input, values, type };
}

describe('<str-field-frame> number fields', () => {
  it('keeps a number within the schema’s minimum and maximum, on the input’s step', async () => {
    const { input, values, type } = await frameOf(rating);
    expect([input.min, input.max, input.step]).toEqual(['1', '5', '0.5']);
    for (const text of ['9', '0', '2.7', '3', '', 'x']) type(text);
    expect(values).toEqual([5, 1, 2.5, 3, null, null]);
  });

  it('takes any number without limits', async () => {
    const { input, values, type } = await frameOf({
      id: 'n',
      type: 'number',
      uiPlugin: '',
      mapTo: [],
    });
    expect(input.hasAttribute('min')).toBe(false);
    type('-12.34');
    expect(values).toEqual([-12.34]);
  });
});

describe("<str-field-frame> a plugin's check (#560)", () => {
  it('runs it on each change: errors as its error, warnings under it, sent to the post', async () => {
    registerField({
      id: 'checked',
      type: 'string',
      check: async (value, _field, { values }) => ({
        errors: value === 'bad' ? ['Bad value'] : [],
        warnings: [`Seen ${String(values.checked)}`],
      }),
    });
    const frame = document.createElement('str-field-frame') as StrFieldFrame;
    frame.field = { id: 'checked', type: 'string', uiPlugin: 'checked', mapTo: [] };
    const sent: unknown[] = [];
    document.body.addEventListener('str-field-issues', (e) => sent.push((e as CustomEvent).detail));
    document.body.append(frame);
    frame.value = 'bad';
    for (let i = 0; i < 4; i++) await frame.updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 0));
    await frame.updateComplete;
    expect(frame.shadowRoot?.querySelector('[part=error]')?.textContent).toBe('Bad value');
    expect(frame.shadowRoot?.querySelector('[part=warning]')?.textContent).toContain('Seen bad');
    expect(sent[sent.length - 1]).toEqual({ errors: ['Bad value'], warnings: ['Seen bad'] });
    // Shown: what was found goes (#705)
    frame.mode = 'view';
    for (let i = 0; i < 3; i++) await frame.updateComplete;
    expect(frame._issues()).toEqual({ errors: [], warnings: [] });
    expect(sent[sent.length - 1]).toEqual({ errors: [], warnings: [] });
  });

  it('says nothing of an empty field until it’s touched, then that it’s required (#691, round 7)', async () => {
    registerField({
      id: 'number-only',
      type: 'number',
      check: (value) => ({
        errors: typeof value === 'number' ? [] : ['Rating must be a number'],
        warnings: [],
      }),
    });
    const frame = document.createElement('str-field-frame') as StrFieldFrame;
    frame.field = {
      id: 'rating',
      type: 'number',
      uiPlugin: 'number-only',
      required: true,
      metadata: { label: 'Rating' },
      mapTo: [],
    };
    frame.value = null;
    document.body.append(frame);
    const error = async () => {
      for (let i = 0; i < 3; i++) await frame.updateComplete;
      await new Promise((resolve) => setTimeout(resolve, 0));
      await frame.updateComplete;
      return frame.shadowRoot?.querySelector('[part=error]')?.textContent ?? '';
    };
    expect(await error()).toBe('');
    // An input that only says the value it has (drawn first) doesn't touch it
    frame.dispatchEvent(new CustomEvent('str-value-changed', { detail: { value: null } }));
    expect(await error()).toBe('');
    frame._changed(4);
    expect(await error()).toBe('');
    frame._changed(null);
    expect(await error()).toBe('Rating is required');
  });

  it('starts untouched again when its post restarts (published, a draft opened; review 6471350205)', async () => {
    const { restartPost } = await import('./postOutbox');
    const frame = document.createElement('str-field-frame') as StrFieldFrame;
    frame.field = {
      id: 'venue',
      type: 'string',
      uiPlugin: 'text',
      required: true,
      metadata: { label: 'Venue' },
      mapTo: [],
    };
    frame.value = null;
    const post = Object.assign(document.createElement('div'), { _frames: () => [frame] });
    document.body.append(post, frame);
    frame._changed('x');
    frame._changed(null);
    await frame.updateComplete;
    expect(frame.shadowRoot?.querySelector('[part=error]')?.textContent).toBe('Venue is required');
    restartPost(post);
    await frame.updateComplete;
    expect(frame._touched).toBe(false);
    expect(frame.shadowRoot?.querySelector('[part=error]')).toBeNull();
    post.remove();
    frame.remove();
  });

  it("forgets another field's issues, and a check still on its way for it (#705)", async () => {
    let answer: (found: { errors: string[]; warnings: string[] }) => void = () => {};
    registerField({
      id: 'slow',
      type: 'string',
      check: () => new Promise((resolve) => (answer = resolve)),
    });
    const frame = document.createElement('str-field-frame') as StrFieldFrame;
    frame.field = { id: 'a', type: 'string', uiPlugin: 'slow', mapTo: [] };
    document.body.append(frame);
    frame.value = 'x';
    await frame.updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 0));
    frame.field = { id: 'b', type: 'string', uiPlugin: '', mapTo: [] };
    await frame.updateComplete;
    answer({ errors: ['For a'], warnings: [] });
    await new Promise((resolve) => setTimeout(resolve, 0));
    await frame.updateComplete;
    expect(frame._issues()).toEqual({ errors: [], warnings: [] });
  });
});

describe('<str-field-frame> metadata.hint (Q39 on #691)', () => {
  it('shows the hint as code after the label while composing, not in view', async () => {
    const field: PostField = {
      id: 'p1',
      type: 'string',
      uiPlugin: '',
      mapTo: [],
      metadata: { label: 'Post type', hint: 'postType' },
    };
    const frame = document.createElement('str-field-frame') as StrFieldFrame;
    frame.field = field;
    document.body.append(frame);
    await frame.updateComplete;
    const hint = () => frame.shadowRoot?.querySelector('[part=label-hint]')?.textContent;
    expect(hint()).toBe('postType');
    frame.mode = 'view';
    frame.value = 'x';
    await frame.updateComplete;
    expect(hint()).toBeUndefined();
  });
});

describe('<str-field-frame> in its post (#691: attached fields, the post type)', () => {
  /** An input that records what the frame gives it */
  class RecordingInput extends HTMLElement {
    manifest?: { fields: PostField[] };
    formData?: Record<string, unknown>;
  }
  customElements.define('test-recording-input', RecordingInput);

  const review: PostField = {
    id: 'review',
    type: 'string',
    uiPlugin: 'textarea',
    mapTo: [{ kind: 1, target: 'content' }],
  };
  const tags: PostField = {
    id: 'tags',
    type: 'string[]',
    uiPlugin: 'test-tags',
    attachTo: 'review',
    mapTo: [{ kind: 1, target: 'tag', tagName: 't' }],
  };
  const lists: PostField = {
    id: 'lists',
    type: 'string[]',
    uiPlugin: 'test-recording',
    mapTo: [],
    input: { saveField: 'venue' },
  };
  const venue: PostField = {
    id: 'venue',
    type: 'object',
    uiPlugin: '',
    mapTo: [],
    input: { entityManifest: 'venue-entity-v1' },
  };

  const stops: Array<() => void> = [];
  afterEach(() => {
    for (const stop of stops.splice(0)) stop();
  });

  async function fieldsOf(fields: PostField[], value: Record<string, unknown> = {}) {
    const form = document.createElement('str-post-fields');
    form.manifest = { id: 'review', version: '1.0.0', fields } as never;
    form.value = value;
    document.body.append(form);
    await form.updateComplete;
    const frames = [
      ...(form.shadowRoot?.querySelectorAll('str-field-frame') ?? []),
    ] as StrFieldFrame[];
    for (const frame of frames) frame.requestUpdate();
    await Promise.all(frames.map((frame) => frame.updateComplete));
    const frame = (id: string) => frames.find((f) => f.field?.id === id) as StrFieldFrame;
    return { form, frame };
  }

  it('shows an attached field as its text’s toolbar, with no input of its own', async () => {
    stops.push(
      registerField({ id: 'test-tags', type: 'string[]', inputTagName: 'test-recording-input' })
    );
    const pressed: unknown[] = [];
    stops.push(
      registerAction<ToolbarAction>({
        id: 'test-tags-add',
        field: 'test-tags',
        place: 'field-toolbar',
        buttons: () => [
          {
            id: 'add',
            icon: '#',
            label: 'Add a tag',
            onClick: (ctx) => {
              pressed.push(ctx.targetField.id);
            },
          },
        ],
      })
    );
    const { frame } = await fieldsOf([review, tags]);
    expect(frame('tags').hasAttribute('omitted')).toBe(true);
    const button = frame('review').shadowRoot?.querySelector(
      '.field-toolbar button'
    ) as HTMLButtonElement;
    expect(button.getAttribute('aria-label')).toBe('Add a tag');
    button.click();
    expect(pressed).toEqual(['review']);
  });

  it('gives a plugin’s input the post type and the values around it (a list’s saveField)', async () => {
    stops.push(
      registerField({
        id: 'test-recording',
        type: 'string[]',
        inputTagName: 'test-recording-input',
      })
    );
    const { frame } = await fieldsOf([venue, lists], { venue: { name: 'Cross Club' } });
    const input = frame('lists').shadowRoot?.querySelector(
      'test-recording-input'
    ) as RecordingInput;
    expect(input.manifest?.fields.map((f) => f.id)).toEqual(['venue', 'lists']);
    expect(input.formData).toMatchObject({ venue: { name: 'Cross Club' } });
  });
});

describe('<str-field-frame> a plugin tag that is no custom element (#705)', () => {
  it('is not put into the markup', async () => {
    registerField({ id: 'badTag', type: 'string', inputTagName: 'img src=x onerror=alert(1)' });
    const frame = document.createElement('str-field-frame') as StrFieldFrame;
    frame.field = { id: 'b', type: 'string', uiPlugin: 'badTag', mapTo: [] };
    document.body.append(frame);
    await frame.updateComplete;
    expect(frame.shadowRoot?.querySelector('img')).toBeNull();
    expect(frame.shadowRoot?.querySelector('input')).not.toBeNull();
  });
});

describe('<str-field-frame> a text being typed', () => {
  const text = (id: string, uiPlugin: string): PostField => ({
    id,
    type: 'string',
    uiPlugin,
    mapTo: [],
  });

  it.each([
    ['textarea', 'textarea'],
    ['input', ''],
  ])(
    'keeps a %s’s text when the frame draws again before the field is left',
    async (tag, uiPlugin) => {
      const frame = document.createElement('str-field-frame') as StrFieldFrame;
      frame.field = text('text', uiPlugin);
      document.body.append(frame);
      await frame.updateComplete;
      const input = frame.shadowRoot?.querySelector(tag) as HTMLInputElement;
      input.value = 'Typed';
      input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      // As another field's change does, e.g. an upload that ends
      frame.requestUpdate();
      await frame.updateComplete;
      expect([input.value, frame.value]).toEqual(['Typed', 'Typed']);
    }
  );
});

it('<str-field-frame> shows the placeholder in its text and number inputs (#910)', async () => {
  const shown = async (type: 'string' | 'number', uiPlugin: string) => {
    const metadata = { placeholder: 'E.g. this' };
    const frame = document.createElement('str-field-frame') as StrFieldFrame;
    frame.field = { id: 'it', type, uiPlugin, mapTo: [], metadata };
    document.body.append(frame);
    await frame.updateComplete;
    return frame.shadowRoot?.querySelector('input, textarea')?.getAttribute('placeholder');
  };
  expect([
    await shown('string', ''),
    await shown('string', 'textarea'),
    await shown('number', ''),
  ]).toEqual(['E.g. this', 'E.g. this', 'E.g. this']);
});

it('<str-field-frame> in view: a choice by its label, a part of JSON content with its label (#473)', async () => {
  const shown = async (mapTo: PostField['mapTo']) => {
    const frame = document.createElement('str-field-frame') as StrFieldFrame;
    const options = [{ value: 'low', label: 'First visit' }];
    const metadata = { label: 'Knows it' };
    frame.field = {
      id: 'known',
      type: 'enum',
      uiPlugin: 'select',
      mapTo,
      metadata,
      input: { options },
    };
    frame.value = 'low';
    frame.mode = 'view';
    document.body.append(frame);
    await frame.updateComplete;
    const text = (part: string) => frame.shadowRoot?.querySelector(part)?.textContent;
    return [text('[part=label]'), text('.value')];
  };
  const part = { kind: 30078, target: 'content', path: 'known' } as const;
  expect(await shown([part])).toEqual(['Knows it', 'First visit']);
  expect(await shown([{ kind: 1, target: 'content' }, part])).toEqual([undefined, 'First visit']);
});

describe('<str-field-frame> labels in view mode', () => {
  it('leaves out the text’s label, not that of a venue in a role, which also writes a line there', () => {
    const frame = document.createElement('str-field-frame') as StrFieldFrame;
    const mapTo = [{ kind: 1, target: 'content' as const }];
    const text: PostField = { id: 'review', type: 'string', uiPlugin: '', mapTo };
    const venue: PostField = {
      id: 'tasting_at',
      type: 'geo[]',
      uiPlugin: '',
      mapTo,
      input: { linkOnly: true },
    };
    expect(frame._label(text, true)).toBe(nothing);
    expect(frame._label(venue, true)).not.toBe(nothing);
  });
});

describe('files dropped on a field', () => {
  it('go to that field, not to another one of the form', async () => {
    const frames = [frameWithTaker(), frameWithTaker()] as const;
    const drop = Object.assign(new Event('drop', { bubbles: true, cancelable: true }), {
      dataTransfer: { types: ['Files'], files: [new File(['x'], 'a.png')] },
    });
    frames[1].frame.dispatchEvent(drop);
    expect(frames[0].addFiles).not.toHaveBeenCalled();
    expect(frames[1].addFiles).toHaveBeenCalledOnce();
  });

  function frameWithTaker() {
    const frame = document.createElement('str-field-frame');
    const addFiles = vi.fn();
    const root = frame.shadowRoot ?? frame.attachShadow({ mode: 'open' });
    root.append(Object.assign(document.createElement('div'), { addFiles }));
    return { frame, addFiles };
  }
});
