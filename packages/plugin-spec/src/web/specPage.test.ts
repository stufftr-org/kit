// @vitest-environment happy-dom
import type { Envelope } from '@stufftr/manifest/envelope';
import { afterEach, expect, it, vi } from 'vitest';
import '@stufftr/render/renderComponents';
import '@stufftr/web/components';
import './specEditor';
import { boxesOf, pageTexts } from './pageBoxes';
import type { StrSpecEditor } from './specEditor';

const zine: Envelope = {
  id: 'zine',
  version: '1.0.0',
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'page',
        state: { gigs: [1, 2] },
        elements: {
          page: {
            type: 'StrSection',
            props: { label: 'Zine' },
            children: ['news', 'gigs', 'write'],
          },
          news: { type: 'StrNotice', props: { text: 'Friday' }, children: [] },
          gigs: { type: 'StrGrid', props: {}, repeat: { statePath: '/gigs' }, children: ['gig'] },
          gig: { type: 'StrNotice', props: { text: 'Gig' }, children: [] },
          write: { type: 'StrPost', props: { title: 'Letter' }, children: ['letter'] },
          letter: { type: 'StrText', props: { label: 'Your letter' }, children: [] },
        },
      } as never,
    },
  ],
};

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

const rect = (width: number) => () => new DOMRect(0, 0, width, 10);

it('boxes what is drawn, with a repeated element twice and the fields of a form (#947)', async () => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(rect(50));
  const editor = Object.assign(document.createElement('str-spec-editor'), {
    manifest: zine,
    view: 'page',
  }) as StrSpecEditor;
  const views: string[] = [];
  editor.addEventListener('str-spec-view-change', (e) =>
    views.push((e as CustomEvent).detail.view)
  );
  document.body.append(editor);
  const heard: string[] = [];
  for (const type of ['str-state-change', 'str-value-changed', 'str-field-issues'])
    document.body.addEventListener(type, (e) => heard.push(e.type));
  const boxes = () =>
    [
      ...(editor.shadowRoot
        ?.querySelector('str-spec-page')
        ?.shadowRoot?.querySelectorAll<HTMLButtonElement>('.box') ?? []),
    ].map((box) => box.getAttribute('aria-label'));
  await expect
    .poll(boxes, { timeout: 3000 })
    .toEqual([
      'page (StrSection)',
      'news (StrNotice)',
      'gigs (StrGrid)',
      'gig (StrNotice) · shown 2 times',
      'gig (StrNotice) · shown 2 times',
      'write (StrPost)',
      'letter (StrText)',
    ]);
  const drawn = editor.shadowRoot
    ?.querySelector('str-spec-page')
    ?.shadowRoot?.querySelector('[inert]');
  expect(drawn?.querySelector('str-render')).not.toBeNull();
  // The page's own events don't reach the post around the editor
  for (const type of ['str-state-change', 'str-value-changed', 'str-field-issues'])
    drawn
      ?.querySelector('str-render')
      ?.dispatchEvent(new CustomEvent(type, { bubbles: true, composed: true }));
  expect(heard).toEqual([]);
  editor.shadowRoot
    ?.querySelector('str-segmented')
    ?.dispatchEvent(new CustomEvent('str-segmented-change', { detail: { value: 'tree' } }));
  await editor.updateComplete;
  expect(views).toEqual(['tree']);
  expect(editor.shadowRoot?.querySelector('str-tree')).not.toBeNull();
});

it('leaves out what takes no room', () => {
  const stage = document.createElement('div');
  const shown = document.createElement('div');
  const empty = document.createElement('div');
  vi.spyOn(shown, 'getBoundingClientRect').mockImplementation(rect(20));
  vi.spyOn(empty, 'getBoundingClientRect').mockImplementation(rect(0));
  const drawn = [
    { id: 'shown', element: shown },
    { id: 'empty', element: empty },
  ];
  expect(boxesOf(stage, drawn).map((box) => box.id)).toEqual(['shown']);
});

it('finds the texts of an element, not the same ones of an element in it', () => {
  vi.spyOn(Range.prototype, 'getBoundingClientRect').mockImplementation(rect(30));
  const stage = document.createElement('div');
  stage.innerHTML = '<section><h2> Zine </h2><p>Zine</p></section>';
  document.body.append(stage);
  const page = { id: 'page', element: stage.querySelector('section') as Element };
  const inside = { id: 'inside', element: stage.querySelector('p') as Element };
  const texts = { label: 'Zine', other: 'Not drawn' };
  const found = pageTexts(stage, page, [page, inside], texts, { x: 5, y: 5 });
  expect(found.map(({ name, value, isThere }) => ({ name, value, isThere }))).toEqual([
    { name: 'label', value: 'Zine', isThere: true },
  ]);
});

it("writes a text typed on somebody else's page as a change over it", async () => {
  const child: Envelope = { id: 'mine', version: '1.0.0', extends: ['zine'], body: [] };
  const editor = Object.assign(document.createElement('str-spec-editor'), {
    manifest: child,
    parent: zine,
    view: 'page',
  }) as StrSpecEditor;
  const written: Envelope[] = [];
  editor.addEventListener('str-spec-change', (e) =>
    written.push((e as CustomEvent<{ manifest: Envelope }>).detail.manifest)
  );
  document.body.append(editor);
  await editor.updateComplete;
  editor.shadowRoot
    ?.querySelector('str-spec-page')
    ?.dispatchEvent(
      new CustomEvent('str-page-text', { detail: { id: 'news', name: 'text', value: 'Saturday' } })
    );
  expect(written).toHaveLength(1);
  expect(written[0]?.extends).toEqual(['zine']);
  expect(written[0]?.body[0]?.spec.elements).toEqual({ news: { props: { text: 'Saturday' } } });
});
