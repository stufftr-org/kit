// @vitest-environment happy-dom
import { prefersUploadLater, rememberUploadLater } from '@stufftr/local/browser';
import { afterEach, describe, expect, it, vi } from 'vitest';
import './fieldActionPanel';
import type { PanelFieldAction, StrFieldActionPanel } from './fieldActionPanel';

const action = (uploadLater?: PanelFieldAction['uploadLater']): PanelFieldAction => ({
  icon: 'image',
  label: 'Add media',
  run: () => {},
  setting: {
    label: 'Quality',
    options: [{ value: 'high', label: 'High' }],
    value: 'high',
    onChange: () => {},
  },
  uploadLater,
});

async function panel(of: PanelFieldAction): Promise<StrFieldActionPanel> {
  const element = document.createElement('str-field-action-panel') as StrFieldActionPanel;
  element.action = of;
  document.body.append(element);
  await element.updateComplete;
  return element;
}
const box = (element: StrFieldActionPanel) =>
  element.shadowRoot?.querySelector<HTMLInputElement>('[part="upload-later"] input');

describe('"On Wi-Fi only" in "Add media"’s panel (#691 round 8)', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    localStorage.clear();
  });

  it('shows the one setting above the quality, and changes it', async () => {
    rememberUploadLater(true);
    const element = await panel(action({ label: 'Upload later, on wifi' }));
    const input = box(element);
    expect(input?.checked).toBe(true);
    // Above the choice
    const parts = [
      ...(element.shadowRoot?.querySelectorAll('[part="upload-later"], str-choice-list') ?? []),
    ];
    expect(parts.map((p) => p.localName)).toEqual(['label', 'str-choice-list']);
    if (!input) return;
    input.checked = false;
    input.dispatchEvent(new Event('change'));
    expect(prefersUploadLater()).toBe(false);
  });

  it('follows the post’s ▾ menu', async () => {
    const element = await panel(action({ label: 'Upload later, on wifi' }));
    expect(box(element)?.checked).toBe(false);
    rememberUploadLater(true);
    await element.updateComplete;
    expect(box(element)?.checked).toBe(true);
  });

  it('stays off when storage refuses the choice (review 6482859972)', async () => {
    const element = await panel(action({ label: 'Upload later, on wifi' }));
    const refuse = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    const input = box(element);
    if (!input) throw new Error('no checkbox');
    input.checked = true;
    input.dispatchEvent(new Event('change'));
    await element.updateComplete;
    refuse.mockRestore();
    expect(prefersUploadLater()).toBe(false);
    expect(input.checked).toBe(false);
  });

  it('not where the post doesn’t offer it', async () => {
    expect(box(await panel(action()))).toBeNull();
  });
});
