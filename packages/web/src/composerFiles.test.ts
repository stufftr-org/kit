// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { addFilesToComposer, openComposerItem } from './composerFiles';

/** A composer whose menu (or field) is in a shadow root inside its own */
const composerWith = (tag: string, properties: object): HTMLElement => {
  const composer = document.createElement('div');
  const inner = document.createElement('div');
  inner
    .attachShadow({ mode: 'open' })
    .append(Object.assign(document.createElement(tag), properties));
  composer.attachShadow({ mode: 'open' }).append(inner);
  document.body.append(composer);
  return composer;
};

afterEach(() => document.body.replaceChildren());

describe('a composer’s parts, from outside', () => {
  it('opens an item of its menu with properties (#951)', async () => {
    const openItem = vi.fn(async () => true);
    const composer = composerWith('str-post-menu', { openItem, composer: {} });
    expect(await openComposerItem(composer, 'ai-fill', { text: 'Friday' })).toBe(true);
    expect(openItem).toHaveBeenCalledWith('ai-fill', { text: 'Friday' });
  });

  it('is false when the menu isn’t a composer’s, or has no such item', async () => {
    const openItem = vi.fn(async () => false);
    expect(
      await openComposerItem(composerWith('str-post-menu', { openItem }), 'ai-fill', {}, 0)
    ).toBe(false);
    expect(openItem).not.toHaveBeenCalled();
    const composer = composerWith('str-post-menu', { openItem, composer: {} });
    expect(await openComposerItem(composer, 'other')).toBe(false);
  });

  it('gives files to the first field that takes them', async () => {
    const addFiles = vi.fn(async () => {});
    const file = new File(['x'], 'a.png');
    expect(await addFilesToComposer(composerWith('str-media-input', { addFiles }), [file])).toBe(
      true
    );
    expect(addFiles).toHaveBeenCalledWith([file]);
  });
});
