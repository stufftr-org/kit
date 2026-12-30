// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import type { StrCompletingTextarea } from './composerCompletion';
import './composerCompletion';
import { emojiCompleter } from './render/fieldPost';

describe('<str-completing-textarea> (#691)', () => {
  it('takes the id a label names, so its text field has an accessible name', async () => {
    const host = document.createElement('div');
    host.innerHTML =
      '<label for="input-content">Post</label><str-completing-textarea field-id="input-content"></str-completing-textarea>';
    document.body.append(host);
    const element = host.querySelector('str-completing-textarea') as HTMLElement & {
      updateComplete: Promise<unknown>;
    };
    await element.updateComplete;
    const textarea = element.querySelector('textarea');
    expect(textarea?.id).toBe('input-content');
    expect(textarea?.labels?.[0]?.textContent).toBe('Post');
    host.remove();
  });

  it('offers emoji after a colon, and says nothing where there are none (#309)', async () => {
    const element = document.createElement('str-completing-textarea') as StrCompletingTextarea;
    element.completers = [emojiCompleter({ id: 'text', type: 'string', uiPlugin: '', mapTo: [] })];
    const values: string[] = [];
    element.onInput = (value) => {
      values.push(value);
      element.value = value;
    };
    document.body.append(element);
    await element.updateComplete;
    const textarea = element.querySelector('textarea') as HTMLTextAreaElement;
    const type = async (text: string) => {
      textarea.value = text;
      textarea.setSelectionRange(text.length, text.length);
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
      await element.updateComplete;
    };

    await type('Note :what is this');
    expect(element.querySelector('.note')).toBeNull();
    await type('Cheers :beer');
    await vi.waitFor(() => expect(element.querySelector('[role=option]')).not.toBeNull());
    element.querySelector<HTMLElement>('[role=option]')?.click();
    expect(values.pop()).toBe('Cheers 🍺 ');
    element.remove();
  });
});
