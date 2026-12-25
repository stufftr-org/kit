// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import './confirmDialog';
import type { StrConfirmDialog } from './confirmDialog';
import './promptDialog';
import type { StrPromptDialog } from './promptDialog';

afterEach(() => document.body.replaceChildren());

const buttonsOf = (el: HTMLElement) => [
  ...(el.shadowRoot?.querySelectorAll<HTMLButtonElement>('.str-dialog-actions button') ?? []),
];

const answers = (el: HTMLElement, ...names: string[]) => {
  const seen: string[] = [];
  for (const name of names) {
    el.addEventListener(name, (e) => {
      const value = (e as CustomEvent<{ value?: string } | null>).detail?.value;
      seen.push(value === undefined ? name : `${name}:${value}`);
    });
  }
  return seen;
};

describe('<str-confirm-dialog>', () => {
  async function confirm() {
    const el = document.createElement('str-confirm-dialog') as StrConfirmDialog;
    el.heading = 'Delete?';
    el.message = 'It can’t be undone.';
    el.confirmLabel = 'Delete';
    el.variant = 'danger';
    el.open = true;
    document.body.append(el);
    await el.updateComplete;
    return el;
  }

  it('gives no parts a theme could hide what it asks with (review on #705)', async () => {
    const el = await confirm();
    expect(el.shadowRoot?.querySelectorAll('[part], [exportparts]')).toHaveLength(0);
  });

  it('shows the message, Cancel and the action', async () => {
    const el = await confirm();
    expect(el.shadowRoot?.textContent).toContain('It can’t be undone.');
    const [cancel, primary] = buttonsOf(el);
    expect(cancel?.textContent?.trim()).toBe('Cancel');
    expect(primary?.textContent?.trim()).toBe('Delete');
    expect(primary?.classList.contains('str-danger')).toBe(true);
  });

  it('fires str-confirm on the action, str-cancel on Cancel', async () => {
    const el = await confirm();
    const seen = answers(el, 'str-confirm', 'str-cancel');
    buttonsOf(el)[1]?.click();
    expect(seen).toEqual(['str-confirm']);
    el.open = false;
    await el.updateComplete;
    el.open = true;
    await el.updateComplete;
    buttonsOf(el)[0]?.click();
    await el.updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(seen).toEqual(['str-confirm', 'str-cancel']);
    expect(el.open).toBe(false);
  });

  it('says whether Cancel closed it, or Close or Escape', async () => {
    const el = await confirm();
    const details: unknown[] = [];
    el.addEventListener('str-cancel', (e) => details.push((e as CustomEvent).detail));
    el.close();
    await el.updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 0));
    el.open = true;
    await el.updateComplete;
    buttonsOf(el)[0]?.click();
    await el.updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(details).toEqual([{ button: false }, { button: true }]);
  });

  it('disables the action while busy, and hides the buttons when done', async () => {
    const el = await confirm();
    el.busy = true;
    el.busyLabel = 'Deleting…';
    await el.updateComplete;
    expect(buttonsOf(el)[1]?.disabled).toBe(true);
    expect(buttonsOf(el)[1]?.textContent?.trim()).toBe('Deleting…');
    el.done = true;
    await el.updateComplete;
    expect(buttonsOf(el)).toEqual([]);
  });
});

describe('<str-prompt-dialog>', () => {
  it('submits the value written', async () => {
    const el = document.createElement('str-prompt-dialog') as StrPromptDialog;
    el.heading = 'Rename';
    el.label = 'Name';
    el.value = 'Old';
    el.confirmLabel = 'Save';
    el.open = true;
    document.body.append(el);
    await el.updateComplete;
    const seen = answers(el, 'str-submit', 'str-cancel');
    const input = el.shadowRoot?.querySelector('input');
    expect(input?.value).toBe('Old');
    if (input) input.value = 'New';
    el.shadowRoot?.querySelector('form')?.requestSubmit();
    expect(seen).toEqual(['str-submit:New']);
    expect(buttonsOf(el).map((b) => b.textContent?.trim())).toEqual(['Cancel', 'Save']);
  });

  it('fires str-cancel without a detail when Cancel closes it, not after a submit', async () => {
    const el = document.createElement('str-prompt-dialog') as StrPromptDialog;
    el.heading = 'Rename';
    el.open = true;
    document.body.append(el);
    await el.updateComplete;
    const details: unknown[] = [];
    el.addEventListener('str-cancel', (e) => details.push((e as CustomEvent).detail));
    el.shadowRoot?.querySelector('form')?.requestSubmit();
    el._onClose();
    expect(details).toEqual([]);
    el.open = false;
    await el.updateComplete;
    el.open = true;
    await el.updateComplete;
    buttonsOf(el)[0]?.click();
    el._onClose();
    expect(details).toEqual([null]);
  });
});
