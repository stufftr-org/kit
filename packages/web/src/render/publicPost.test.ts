// @vitest-environment happy-dom

import { registerField } from '@stufftr/plugins/fields';
import { afterEach, expect, it } from 'vitest';
import './fieldFrame';
import type { StrFieldFrame } from './fieldFrame';

afterEach(() => document.body.replaceChildren());

/** What the frame's view element is told, drawn by a `<str-render>` with this page */
async function told(event: object | undefined, space?: string): Promise<unknown> {
  registerField({ id: 'told-test', type: 'string', viewTagName: 'told-test' });
  // Stands for the drawing: only its `host` and shadow root matter here
  const render = Object.assign(document.createElement('div'), { host: { mode: 'view', event } });
  Object.defineProperty(render, 'localName', { value: 'str-render' });
  const post = Object.assign(document.createElement('str-post'), { space });
  const frame = document.createElement('str-field-frame') as StrFieldFrame;
  frame.mode = 'view';
  frame.field = { id: 'x', type: 'string', uiPlugin: 'told-test', mapTo: [] };
  frame.value = 'v';
  post.append(frame);
  render.attachShadow({ mode: 'open' }).append(post);
  document.body.append(render);
  await frame.updateComplete;
  const view = frame.shadowRoot?.querySelector('told-test');
  return (view as { isPublic?: unknown } | null | undefined)?.isPublic;
}

it('a field view is told its post is public, only when that is known (#705)', async () => {
  expect(await told({ id: '1' })).toBe(true);
  expect(await told({ id: '1', private: true })).toBe(false);
  expect(await told({ id: '1' }, 'group')).toBe(false);
  expect(await told(undefined)).toBe(false);
});
