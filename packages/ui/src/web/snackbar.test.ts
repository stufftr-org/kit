import { describe, expect, it, vi } from 'vitest';

vi.stubGlobal('HTMLElement', class {});
vi.stubGlobal('customElements', { define: () => undefined, get: () => undefined });
const { isEditableTarget, isUndoShortcutKey, remainingAfterPause } = await import('./snackbar');

describe('<str-snackbar> helpers', () => {
  it('matches Cmd/Ctrl+Z without Shift or Alt', () => {
    expect(isUndoShortcutKey({ key: 'z', ctrlKey: true })).toBe(true);
    expect(isUndoShortcutKey({ key: 'Z', metaKey: true })).toBe(true);
    expect(isUndoShortcutKey({ key: 'z', ctrlKey: true, shiftKey: true })).toBe(false);
    expect(isUndoShortcutKey({ key: 'z' })).toBe(false);
  });

  it('ignores editable targets and preserves minimum remaining time on pause', () => {
    expect(isEditableTarget({ tagName: 'INPUT' })).toBe(true);
    expect(isEditableTarget({ tagName: 'TEXTAREA' })).toBe(true);
    expect(isEditableTarget({ isContentEditable: true })).toBe(true);
    expect(isEditableTarget({ tagName: 'BUTTON' })).toBe(false);
    expect(remainingAfterPause(7000, 2000)).toBe(5000);
    expect(remainingAfterPause(2000, 1900)).toBe(1500);
  });
});
