// @vitest-environment happy-dom

import { registerManifestAt } from '@stufftr/manifest/lookup';
import { reviewManifest } from '@stufftr/test-fixtures/formatExamples';
import { afterEach, expect, it, vi } from 'vitest';
import './postElement';
import type { StrPost } from './postElement';

vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<typeof import('@stufftr/signer')>()),
  fetchEvents: async () => [],
}));

const PARENT = 'missing-parent-base';
const child = { ...reviewManifest, id: 'missing-parent-child', extends: PARENT };

afterEach(() => document.body.replaceChildren());

const draw = async (mode: 'compose' | 'view') => {
  const el = document.createElement('str-post') as StrPost;
  Object.assign(el, { postType: child.id, mode });
  document.body.append(el);
  await vi.waitFor(() => expect(el._type).toBeDefined());
  await el.updateComplete;
  return el;
};

it('gives no form while a parent is missing, and one once it is found (#748)', async () => {
  const stops = [registerManifestAt(child.id, child)];
  const shown = await draw('view');
  expect(shown.shadowRoot?.querySelector('str-render')).not.toBeNull();

  const el = await draw('compose');
  expect(el.shadowRoot?.textContent).toContain(PARENT);
  expect(el.shadowRoot?.querySelector('str-render')).toBeNull();

  stops.push(registerManifestAt(PARENT, { ...reviewManifest, id: PARENT }));
  el.shadowRoot?.querySelector<HTMLButtonElement>('button')?.click();
  await vi.waitFor(() => expect(el.shadowRoot?.querySelector('str-render')).not.toBeNull());
  for (const stop of stops) stop();
});
