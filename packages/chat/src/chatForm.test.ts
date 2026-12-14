import { describe, expect, it } from 'vitest';
import {
  chatFormOf,
  formParts,
  parseChatForm,
  showsPlugin,
  viewPluginsOf,
  writesMarkdown,
} from './chatForm';

describe('the chat form', () => {
  it('comes from the plugin shorthand', () => {
    const form = chatFormOf(['markdown', 'media', 'links', 'profile', 'geo']);
    const { text, files, attach } = formParts(form);
    expect(text).toMatchObject({ id: 'content', uiPlugin: 'markdown' });
    expect(files).toMatchObject({ uiPlugin: 'media', input: { accept: ['*/*'] } });
    expect(attach).toEqual([
      { id: 'geo', type: 'string', uiPlugin: 'geo', input: { precision: 9 } },
    ]);
    expect(writesMarkdown(chatFormOf(['geo']))).toBe(false);
  });

  it('takes a manifest-like form, with its plugins config', () => {
    const json = JSON.stringify({
      fields: [
        { id: 'content', type: 'string', uiPlugin: 'markdown' },
        { id: 'photos', type: 'string[]', uiPlugin: 'media', input: { quality: 'low' } },
        { id: 'when', type: 'date', uiPlugin: 'date', metadata: { label: 'Meet at' } },
      ],
    });
    const form = parseChatForm(json);
    expect(form && formParts(form).files?.input).toEqual({ quality: 'low' });
    expect(form && formParts(form).attach.map((f) => f.id)).toEqual(['when']);
    expect(parseChatForm('{"fields":[{"id":1}]}')).toBeUndefined();
    expect(parseChatForm('nope')).toBeUndefined();
  });

  it("shows the form's plugins and the view-only ones, or what the app says", () => {
    const form = chatFormOf(['media', 'geo']);
    expect(viewPluginsOf(form)).toEqual(['media', 'geo', 'links', 'profile']);
    expect(showsPlugin(viewPluginsOf(form, ['*']), 'stars')).toBe(true);
    expect(showsPlugin(viewPluginsOf(form), 'stars')).toBe(false);
  });
});
