// @vitest-environment happy-dom

import type { NostrPostManifest } from '@stufftr/manifest/types';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rememberKey, setAiKeyStore } from '../browser';
import { registerAiProvider } from '../index';
import type { StrAiFill } from './aiFill';
import './aiFill';

const manifest: NostrPostManifest = {
  id: 'artist',
  version: '1',
  fields: [
    { id: 'title', type: 'string', required: true, uiPlugin: 'text', mapTo: [] },
    { id: 'site', type: 'string', uiPlugin: 'text', mapTo: [] },
    { id: 'shop', type: 'string', uiPlugin: 'text', mapTo: [] },
  ],
};

const SITE = 'https://band.example/';
const MADE_UP = 'https://shop.example/band';

const settle = async (el: StrAiFill): Promise<void> => {
  for (let i = 0; i < 4; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await el.updateComplete;
  }
};

const draw = async (answer: object) => {
  const off = registerAiProvider({
    id: 'fake',
    name: 'Fake',
    keyLabel: 'Key',
    keyUrl: 'https://keys.example',
    ask: async () => JSON.stringify(answer),
  });
  rememberKey('fake', 'k');
  const el = document.createElement('str-ai-fill') as StrAiFill;
  const restart = vi.fn();
  el.composer = { manifest, restart };
  document.body.append(el);
  await el.updateComplete;
  const root = el.shadowRoot as ShadowRoot;
  const text = root.querySelector('textarea') as HTMLTextAreaElement;
  text.value = `The Band, ${SITE}`;
  text.dispatchEvent(new Event('input'));
  const submit = async () => {
    root.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    await settle(el);
  };
  return { root, restart, submit, settle: () => settle(el), off };
};

afterEach(() => {
  document.body.replaceChildren();
  setAiKeyStore();
  localStorage.clear();
});

describe('<str-ai-fill> (#347)', () => {
  it('fills the form at once when the text has every link', async () => {
    const { restart, submit, off } = await draw({ title: 'The Band', site: SITE, shop: null });
    await submit();
    expect(restart).toHaveBeenCalledWith({ title: 'The Band', site: SITE });
    off();
  });

  it('asks about a link the text doesn’t have, and fills it in only when ticked', async () => {
    const answer = { title: 'The Band', site: SITE, shop: MADE_UP };
    const { root, restart, submit, settle: drawn, off } = await draw(answer);
    await submit();
    expect(restart).not.toHaveBeenCalled();
    expect([...root.querySelectorAll('.link a')].map((a) => a.getAttribute('href'))).toEqual([
      MADE_UP,
    ]);
    await submit();
    expect(restart).toHaveBeenLastCalledWith({ title: 'The Band', site: SITE });
    await submit();
    const tick = root.querySelector('.link input') as HTMLInputElement;
    tick.checked = true;
    tick.dispatchEvent(new Event('change'));
    await drawn();
    await submit();
    expect(restart).toHaveBeenLastCalledWith(answer);
    off();
  });

  it('keeps the keys in the app’s own store', async () => {
    const keys = new Map<string, string | undefined>([['fake', 'from the app']]);
    setAiKeyStore({ get: (id) => keys.get(id), set: (id, key) => void keys.set(id, key) });
    const el = document.createElement('str-ai-fill') as StrAiFill;
    el._pick('fake');
    expect(el._key).toBe('from the app');
    rememberKey('fake', undefined);
    expect(keys.get('fake')).toBeUndefined();
    expect(localStorage.length).toBe(0);
  });
});
