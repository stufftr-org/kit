// @vitest-environment happy-dom
import { registerAction } from '@stufftr/plugins/actions';
import { afterEach, describe, expect, it, vi } from 'vitest';
import './eventEnhance';

/** The button on a card (or another element) */
async function buttonOn(tag: string, card: object = {}): Promise<HTMLButtonElement | undefined> {
  const host = Object.assign(document.createElement(tag), card);
  const element = document.createElement('str-event-enhance');
  host.attachShadow({ mode: 'open' }).append(element);
  document.body.append(host);
  await element.updateComplete;
  return element.shadowRoot?.querySelector('button') ?? undefined;
}

afterEach(() => document.body.replaceChildren());

describe('<str-event-enhance> (#509)', () => {
  it('opens AI fill in the editor of an editable card, in an app with AI fill', async () => {
    const openEditor = vi.fn(async () => true);
    const card = { editable: true, openEditor };
    expect(await buttonOn('str-post-card', card)).toBeUndefined();
    const unregister = registerAction({ id: 'ai-fill', place: 'composer-menu' });
    expect(await buttonOn('str-post-card', { ...card, editable: false })).toBeUndefined();
    expect(await buttonOn('str-other', card)).toBeUndefined();
    const button = await buttonOn('str-post-card', card);
    expect(button?.textContent?.trim()).toBe('Enhance with AI');
    button?.click();
    expect(openEditor).toHaveBeenCalledWith('ai-fill', { improve: true });
    unregister();
  });
});
