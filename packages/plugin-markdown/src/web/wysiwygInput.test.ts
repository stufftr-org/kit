// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import './wysiwyg';
import type { StrMarkdownWysiwyg } from './wysiwyg';

describe('<str-markdown-wysiwyg> tells its own changes (review 6471440531)', () => {
  it('fires input once per change: its own, or the native one typing sends', async () => {
    const element = document.createElement('str-markdown-wysiwyg') as StrMarkdownWysiwyg;
    document.body.append(element);
    await element.updateComplete;
    const box = element._box as HTMLElement;
    const told: string[] = [];
    element.addEventListener('input', () => told.push(element.value));
    // A change of its own (Enter after a heading, a format): no native input comes
    box.innerHTML = '<p>Hi</p>';
    element._sync(box);
    element._sync(box);
    expect(told).toEqual(['Hi']);
    // Typing: the native input goes on, nothing more
    box.innerHTML = '<p>Ho</p>';
    box.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true }));
    expect(told).toEqual(['Hi', 'Ho']);
    element.remove();
  });
});
