// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import './composerCompletion';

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
});
