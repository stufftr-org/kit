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

const draw = async (answer: object, values?: Record<string, unknown>) => {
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
  el.composer = { manifest, restart, ...(values ? { values } : {}) };
  document.body.append(el);
  await el.updateComplete;
  const root = el.shadowRoot as ShadowRoot;
  const text = root.querySelector('textarea') as HTMLTextAreaElement;
  text.value = values ? '' : `The Band, ${SITE}`;
  text.dispatchEvent(new Event('input'));
  const submit = async () => {
    root.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    await settle(el);
  };
  return { el, root, restart, submit, settle: () => settle(el), off };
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
    const { root, restart, submit, settle: drawn, el, off } = await draw(answer);
    await submit();
    expect(restart).not.toHaveBeenCalled();
    expect([...root.querySelectorAll('.link a')].map((a) => a.getAttribute('href'))).toEqual([
      MADE_UP,
    ]);
    await submit();
    expect(restart).toHaveBeenLastCalledWith({ title: 'The Band', site: SITE });
    el._done();
    await drawn();
    await submit();
    const tick = root.querySelector('.link input') as HTMLInputElement;
    tick.checked = true;
    tick.dispatchEvent(new Event('change'));
    await drawn();
    await submit();
    expect(restart).toHaveBeenLastCalledWith(answer);
    off();
  });

  it('fills only what is empty, from the form alone, and lists it (#935)', async () => {
    const values = { title: 'My Band' };
    const { el, root, restart, submit, off } = await draw({ title: 'Other', site: SITE }, values);
    const done = vi.fn();
    el.addEventListener('str-action-done', done);
    expect(root.querySelector('.given')?.textContent).toContain('title');
    await submit();
    await submit(); // the site is the AI's: not ticked
    expect(restart).not.toHaveBeenCalled();
    expect(root.textContent).toContain('nothing for the empty fields');
    root.querySelector('button')?.click();
    expect(done).toHaveBeenCalled();
    await el.updateComplete;
    await submit();
    const tick = root.querySelector('.link input') as HTMLInputElement;
    tick.checked = true;
    tick.dispatchEvent(new Event('change'));
    await el.updateComplete;
    await submit();
    expect(restart).toHaveBeenCalledWith({ title: 'My Band', site: SITE });
    expect([...root.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['site']);
    off();
  });

  it('leaves the form’s fixed fields alone (#509)', async () => {
    const answer = { title: 'The Band', site: SITE };
    const { el, root, restart, submit, settle: drawn, off } = await draw(answer);
    el.composer = { manifest, restart, fixedFields: ['title'] };
    await drawn();
    await submit();
    expect(restart).toHaveBeenCalledWith({ site: SITE });
    expect([...root.querySelectorAll('.filled li')].join()).not.toContain('title');
    off();
  });

  it('asks for something to read first', async () => {
    const { root, submit, off } = await draw({}, {});
    await submit();
    expect(root.querySelector('[role=alert]')?.textContent).toContain('Fill in a field');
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

  it('fills the form from another AI’s pasted answer, without a key (#951)', async () => {
    const { root, restart, settle: drawn, off } = await draw({});
    off();
    const details = root.querySelector('.any-ai') as HTMLDetailsElement;
    details.open = true;
    details.dispatchEvent(new Event('toggle'));
    await drawn();
    expect((root.querySelector('str-copy') as HTMLElement & { text: string }).text).toContain(SITE);
    const pasted = root.querySelector('.pasted') as HTMLTextAreaElement;
    pasted.value = `Here you go: {"title":"The Band","site":"${SITE}","mood":"good"}`;
    pasted.dispatchEvent(new Event('input'));
    await drawn();
    root.querySelector<HTMLButtonElement>('.any-ai > button')?.click();
    await drawn();
    expect(restart).toHaveBeenCalledWith({ title: 'The Band', site: SITE });
    expect(root.textContent).toContain('The form has no field for: mood (good)');
  });

  it('keeps the chosen image as the form’s picture, and sets the format of a date it read', async () => {
    const withDate = {
      ...manifest,
      publishFormats: [
        { id: 'day', label: 'All-day', kinds: [1] },
        { id: 'timed', label: 'Timed', kinds: [30023] },
      ],
      fields: [
        ...manifest.fields,
        { id: 'when', type: 'date', uiPlugin: 'text', mapTo: [] },
        { id: 'poster', type: 'media', uiPlugin: 'media', mapTo: [] },
      ],
    } as unknown as NostrPostManifest;
    const { el, root, restart, off } = await draw({});
    const addFiles = vi.fn(async () => true);
    const composer = { manifest: withDate, restart, addFiles, format: 'day' };
    el.composer = composer;
    el.image = new File(['x'], 'poster.png', { type: 'image/png' });
    await el.updateComplete;
    expect(root.textContent).toContain('Use it as the picture in the form too');
    await el._use(withDate, {
      text: '{"publishFormat":"timed","when":{"start":"2027-03-05T20:00"}}',
      links: [],
      ticked: new Set(),
    });
    expect(composer.format).toBe('timed');
    expect(addFiles).toHaveBeenCalledWith([el.image]);
    off();
  });

  describe('improving a page (#509)', () => {
    const page: NostrPostManifest = {
      ...manifest,
      fields: [
        ...manifest.fields,
        { id: 'about', type: 'string', uiPlugin: 'textarea', mapTo: [] },
      ],
    };

    it('shows a better text beside the form’s, and takes it only when ticked', async () => {
      const { el, root, settle: drawn, off } = await draw({ title: null, about: 'A long text.' });
      const values = { title: 'The Band', about: 'Short.' };
      const restart = vi.fn();
      const composer = { manifest: page, values, restart, aiDraft: false };
      el.composer = composer;
      el.improve = true;
      await el.updateComplete;
      root.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
      await drawn();
      expect(restart).not.toHaveBeenCalled();
      expect(root.querySelector('.suggestion')?.textContent).toContain('Short.');
      expect(root.querySelector('.suggestion')?.textContent).toContain('A long text.');
      root.querySelector<HTMLButtonElement>('.suggestions > button')?.click();
      expect(restart).toHaveBeenCalledWith({ title: 'The Band', about: 'A long text.' });
      expect(composer.aiDraft).toBe(true);
      off();
    });

    it('offers first what other people’s versions have, without the AI label', async () => {
      const { root, el, settle: drawn, off } = await draw({});
      const restart = vi.fn();
      const composer = {
        manifest: page,
        values: { title: 'The Band' },
        restart,
        aiDraft: false,
        otherVersions: async () => [{ pubkey: 'b'.repeat(64), values: { about: 'By Bob.' } }],
      };
      el.composer = composer;
      await el._look();
      await drawn();
      expect(root.querySelector('.suggestion')?.textContent).toContain('By Bob.');
      root.querySelector<HTMLButtonElement>('.suggestions > button')?.click();
      expect(restart).toHaveBeenCalledWith({ title: 'The Band', about: 'By Bob.' });
      expect(composer.aiDraft).toBe(false);
      off();
    });
  });
});
