// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import './notice';

afterEach(() => {
  document.body.replaceChildren();
  localStorage.clear();
});

const show = async (attributes: string, inside = '') => {
  document.body.innerHTML = `<str-notice ${attributes}>${inside}</str-notice>`;
  const notice = document.querySelector('str-notice');
  if (!notice) throw new Error('no notice');
  await notice.updateComplete;
  return notice;
};

describe('<str-notice>', () => {
  it('stays hidden once hidden, until its text changes', async () => {
    const notice = await show('kind="beta" hideable remember', '<a href="#">Report</a>');
    expect(notice.shadowRoot?.querySelector('.str-warning')?.textContent).toContain('beta');
    const hidden = vi.fn();
    notice.addEventListener('str-hide', (e) => hidden((e as CustomEvent).detail));
    notice.shadowRoot?.querySelector('button')?.click();
    expect(hidden).toHaveBeenCalledWith({ hidden: true });
    expect((await show('kind="beta" hideable remember', '<a href="#">Report</a>')).hidden).toBe(
      true
    );
    expect((await show('kind="beta" text="Now worse" hideable remember')).hidden).toBe(false);
  });

  it('is forgotten without `remember`, and has no Hide unless it is `hideable`', async () => {
    (await show('text="Hi" hideable')).shadowRoot?.querySelector('button')?.click();
    const again = await show('text="Hi"');
    expect(again.hidden).toBe(false);
    expect(again.shadowRoot?.querySelector('button')).toBeNull();
  });
});
