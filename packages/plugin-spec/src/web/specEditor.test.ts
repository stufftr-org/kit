// @vitest-environment happy-dom
import type { Envelope } from '@stufftr/manifest/envelope';
import { afterEach, describe, expect, it } from 'vitest';
import '@stufftr/render/renderComponents';
import '@stufftr/web/components';
import './specEditor';
import type { StrTree, TreeItem } from '@stufftr/ui/web/tree';
import type { StrSpecEditor } from './specEditor';

const page: Envelope = {
  id: 'scene',
  version: '1.0.0',
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'page',
        elements: {
          page: {
            type: 'StrSplit',
            props: {},
            children: [],
            slots: { start: ['topic'], end: ['feed'] },
          },
          topic: { type: 'StrSelect', props: { label: 'Topic' }, children: [] },
          feed: { type: 'StrFeed', props: { limit: 10 }, children: [] },
        },
      },
    },
  ],
};

async function open(manifest: Envelope, parent?: Envelope) {
  const el = document.createElement('str-spec-editor') as StrSpecEditor;
  el.manifest = manifest;
  if (parent) el.parent = parent;
  const changes: Envelope[] = [];
  el.addEventListener('str-spec-change', (e) => changes.push((e as CustomEvent).detail.manifest));
  document.body.append(el);
  await el.updateComplete;
  const root = el.shadowRoot as ShadowRoot;
  // As `<str-tree>` says the user picked an element
  const pick = async (id: string) => {
    root
      .querySelector('str-tree')
      ?.dispatchEvent(new CustomEvent('str-select', { detail: { selected: id } }));
    await el.updateComplete;
  };
  const type = async (selector: string, value: string) => {
    const input = root.querySelector<HTMLInputElement>(selector);
    if (!input) throw new Error(`No ${selector}`);
    input.value = value;
    input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'change'));
    input.dispatchEvent(new Event('input'));
    await el.updateComplete;
  };
  const press = async (label: string) => {
    // ↑ ↓ ✕ of <str-reorder>, by their accessible names
    const reorder = root.querySelector('.element-head str-reorder');
    [...(reorder?.shadowRoot?.querySelectorAll<HTMLButtonElement>('button') ?? [])]
      .find((b) => b.getAttribute('aria-label')?.startsWith(label))
      ?.click();
    await el.updateComplete;
  };
  const spec = () => (changes.slice(-1)[0] ?? manifest).body[0]?.spec;
  /** Sets a prop through its field in the generated props form */
  const set = async (label: string, value: unknown) => {
    const form = root.querySelector('str-render.props-form') as
      | (HTMLElement & { updateComplete: Promise<unknown> })
      | null;
    if (!form) throw new Error('No props form');
    await form.updateComplete;
    const all = [...(form.shadowRoot?.querySelectorAll('*') ?? []), ...form.querySelectorAll('*')];
    const field = all.find(
      (e) => (e as { field?: { metadata?: { label?: string } } }).field?.metadata?.label === label
    );
    if (!field)
      throw new Error(
        `No ${label} field ${all
          .map((e) => `${e.tagName}:${JSON.stringify((e as { field?: unknown }).field)}`)
          .join(' | ')
          .slice(0, 1200)}`
      );
    field.dispatchEvent(new CustomEvent('str-value-changed', { detail: { value } }));
    await el.updateComplete;
  };
  return { el, root, changes, pick, type, press, spec, set };
}

afterEach(() => document.body.replaceChildren());

describe('<str-spec-editor> (#697)', () => {
  it('edits a prop through its contract’s control', async () => {
    const { root, pick, set, spec } = await open(page);
    await pick('feed');
    await set('Limit', 20);
    expect(spec()?.elements.feed?.props).toEqual({ limit: 20 });
    // The form stays while it's typed into
    const form = root.querySelector('str-render.props-form');
    await set('Limit', null);
    expect(spec()?.elements.feed?.props).toEqual({});
    expect(root.querySelector('str-render.props-form')).toBe(form);
  });

  it('keeps the props form’s state changes inside the editor (#705)', async () => {
    const { el, pick, set } = await open(page);
    const outside: unknown[] = [];
    const listen = (e: Event) => outside.push(e);
    document.body.addEventListener('str-state-change', listen);
    try {
      await pick('feed');
      await set('Limit', 20);
      expect(outside).toEqual([]);
      expect(el).toBeDefined();
    } finally {
      document.body.removeEventListener('str-state-change', listen);
    }
  });

  it('keeps JSON that doesn’t parse as a draft, and sets visible', async () => {
    const { root, pick, type, spec, changes } = await open(page);
    await pick('topic');
    await type('#key-visible', '{ "$state": ');
    expect(root.textContent).toContain('Not JSON');
    expect(changes).toHaveLength(0);
    await type('#key-visible', '{ "$state": "/host/screen/width", "gte": 700 }');
    expect(spec()?.elements.topic?.visible).toEqual({ $state: '/host/screen/width', gte: 700 });
  });

  it('offers "+" on the elements that hold others, and deselects (UI finding 7 on #691)', async () => {
    const { el, root, pick } = await open(page);
    const tree = root.querySelector('str-tree') as StrTree;
    // The page (a StrSplit) holds others; a feed doesn't
    expect(tree.items[0]?.addable).toBe(true);
    expect(tree.items[0]?.children?.find((c) => c.id === 'feed')?.addable).toBeUndefined();
    await pick('feed');
    tree.dispatchEvent(new CustomEvent('str-tree-add', { detail: { id: 'page' } }));
    await el.updateComplete;
    await el.updateComplete;
    expect(el._selected).toBe('page');
    expect(root.activeElement?.id).toBe('add-type');
    await pick('');
    expect(el._selected).toBeUndefined();
    expect(root.textContent).toContain('Pick an element to edit it.');
  });

  it('puts Move and Remove at the top of the form, before the props (#691)', async () => {
    const { el, pick } = await open(page);
    await pick('feed');
    const props = el.shadowRoot?.querySelector('.form-panel .props');
    const first = props?.firstElementChild;
    expect(first?.classList.contains('element-head')).toBe(true);
    expect(first?.querySelector('h3')).not.toBeNull();
    expect(first?.querySelector('str-reorder')).not.toBeNull();
    const control = props?.querySelector('str-render, textarea, input');
    expect(control && first ? first.compareDocumentPosition(control) & 4 : 0).toBeTruthy();
  });

  it('adds, orders and removes elements', async () => {
    const { el, pick, type, press, spec } = await open(page);
    await pick('page');
    await type('#add-type', 'StrAggregate');
    await type('#add-slot', 'end');
    el.shadowRoot
      ?.querySelector('form.add')
      ?.dispatchEvent(new Event('submit', { cancelable: true }));
    await el.updateComplete;
    expect(spec()?.elements.page?.slots?.end).toEqual(['feed', 'aggregate']);
    expect(spec()?.elements.aggregate?.type).toBe('StrAggregate');
    // The added element is picked: its actions are at the top of its form
    await press('Move up');
    expect(spec()?.elements.page?.slots?.end).toEqual(['aggregate', 'feed']);
    await pick('feed');
    await press('Remove');
    expect(spec()?.elements.feed).toBeUndefined();
    expect(spec()?.elements.page?.slots?.end).toEqual(['aggregate']);
  });

  it('with a parent, marks what’s inherited and writes only the changes', async () => {
    const child = {
      id: 'my-scene',
      version: '1.0.0',
      extends: '30078:pk:stufftr:scene',
      body: [],
    } as unknown as Envelope;
    const { root, pick, set, changes } = await open(child, page);
    // The badges of the tree's items
    const badges = () => {
      const all = (items: readonly TreeItem[]): string[] =>
        items.flatMap((i) => [...(i.badges ?? []).map((b) => b.text), ...all(i.children ?? [])]);
      return all((root.querySelector('str-tree') as StrTree).items);
    };
    expect(badges()).toContain('inherited');
    await pick('topic');
    await set('Label', 'Genre');
    expect(changes.slice(-1)[0]).toEqual({
      id: 'my-scene',
      version: '1.0.0',
      extends: '30078:pk:stufftr:scene',
      body: [
        {
          format: 'json-render@0.24',
          spec: { elements: { topic: { props: { label: 'Genre' } } } },
        },
      ],
    });
    expect(badges()).toContain('changed');
  });
});
