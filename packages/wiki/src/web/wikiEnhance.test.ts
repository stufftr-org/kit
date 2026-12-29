// @vitest-environment happy-dom
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { registerAction } from '@stufftr/plugins/actions';
import { afterEach, describe, expect, it } from 'vitest';
import './wikiEnhance';

const manifest: NostrPostManifest = { id: 'artist', version: '1', fields: [] };

/** The element, in `parent`'s shadow root; its button's text */
async function buttonIn(parent: string): Promise<string | undefined> {
  const host = document.createElement(parent);
  const element = document.createElement('str-wiki-enhance');
  element.manifest = manifest;
  host.attachShadow({ mode: 'open' }).append(element);
  document.body.append(host);
  await element.updateComplete;
  return element.shadowRoot?.querySelector('button')?.textContent?.trim();
}

afterEach(() => document.body.replaceChildren());

describe('<str-wiki-enhance> (#509)', () => {
  it('is there only where the app has AI fill, once per page', async () => {
    expect(await buttonIn('test-card')).toBeUndefined();
    registerAction({ id: 'ai-fill', place: 'composer-menu', tagName: 'str-ai-fill' });
    expect(await buttonIn('test-card')).toBe('Enhance with AI');
    // The page's card shows it: not in the heading again
    expect(await buttonIn('str-wiki-header')).toBeUndefined();
  });
});
