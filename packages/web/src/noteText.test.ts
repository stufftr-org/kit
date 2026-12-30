// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import './noteText';
import './render/fieldFrame';
import type { PostField } from '@stufftr/manifest/types';
import type { StrNoteText } from './noteText';
import type { StrFieldFrame } from './render/fieldFrame';
import './builtInFields';

describe('<str-note-text>', () => {
  it('shows links and #hashtags in place', async () => {
    const el = document.createElement('str-note-text') as StrNoteText;
    el.value = 'Read https://example.com/a and #beer';
    document.body.append(el);
    await el.updateComplete;
    const root = el.shadowRoot;
    expect(root?.querySelector('a.note-link')?.getAttribute('href')).toBe('https://example.com/a');
    expect(root?.querySelector('.note-hashtag')?.textContent).toContain('beer');
    el.remove();
  });

  it('opens an image large, with the text’s other images and videos; a new tab stays the link’s', async () => {
    const el = document.createElement('str-note-text') as StrNoteText;
    const at = (name: string) => `https://example.com/${name}`;
    el.value = `Bangkok ${at('1.jpg')} ${at('2.mp4')} and ${at('3.png')} ${at('page')}`;
    document.body.append(el);
    await el.updateComplete;
    const box = () => el.shadowRoot?.querySelector('str-lightbox');
    const click = (init?: MouseEventInit) => {
      const event = new MouseEvent('click', { bubbles: true, cancelable: true, ...init });
      el.shadowRoot?.querySelectorAll('a.note-media')[1]?.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(click({ ctrlKey: true })).toBe(false);
    expect(box()).toBeNull();
    expect(click()).toBe(true);
    await vi.waitFor(() => expect(box()?._index).toBe(2));
    expect(box()?.slides).toEqual([
      { url: at('1.jpg'), media: 'image' },
      { url: at('2.mp4'), media: 'video' },
      { url: at('3.png'), media: 'image' },
    ]);
    el.remove();
  });
});

describe('a post’s text in view mode', () => {
  const frame = async (mapTo: PostField['mapTo']) => {
    const el = document.createElement('str-field-frame') as StrFieldFrame;
    el.mode = 'view';
    el.field = {
      id: 'text',
      type: 'string',
      uiPlugin: 'textarea',
      mapTo,
      metadata: { label: 'Text' },
    } as PostField;
    el.value = 'Hello #nostr';
    document.body.append(el);
    await el.updateComplete;
    return el;
  };

  it('is a note’s text without its label when it fills the content', async () => {
    const el = await frame([{ kind: 1, target: 'content' }]);
    expect(el.shadowRoot?.querySelector('label')).toBeNull();
    expect(el.shadowRoot?.querySelector('str-note-text')).not.toBeNull();
    el.remove();
  });

  it('keeps its label in a tag', async () => {
    const el = await frame([{ kind: 1, target: 'tag', tagName: 'summary' }]);
    expect(el.shadowRoot?.querySelector('label')?.textContent).toBe('Text');
    el.remove();
  });
});
