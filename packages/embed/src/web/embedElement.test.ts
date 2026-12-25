// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import './embedElement';
import type { NostrPostEmbed } from './embedElement';

const note = {
  id: 'a'.repeat(64),
  pubkey: 'b'.repeat(64),
  created_at: 1,
  kind: 1,
  tags: [],
  content: 'Hello',
  sig: 's',
};

describe('<str-post-embed> (review 6471440531)', () => {
  it('embeds an event without changing `component`, and goes back to it when the event goes', async () => {
    const element = document.createElement('str-post-embed') as NostrPostEmbed;
    element.component = 'calendar';
    element.event = note as never;
    document.body.append(element);
    await element.updateComplete;
    expect(element.component).toBe('calendar');
    expect(element._chosen).toBe('feed');
    expect(element._text.title).toBe('Hello');
    element.event = undefined;
    await element.updateComplete;
    expect(element._chosen).toBe('calendar');
    expect(element._text.title).toBeUndefined();
    element.remove();
  });

  it('a deployment’s banner goes once the form changes', async () => {
    const element = document.createElement('str-post-embed') as NostrPostEmbed;
    document.body.append(element);
    element._tab = 'page';
    await element.updateComplete;
    element._done = { url: 'https://site.example/', reused: false };
    await element.updateComplete;
    expect(element.shadowRoot?.textContent).toContain('https://site.example/');
    element._text = { ...element._text, title: 'Other' };
    await element.updateComplete;
    expect(element._done).toBeUndefined();
    element.remove();
  });
});
