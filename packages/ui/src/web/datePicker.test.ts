// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import './datePicker';
import type { StrDatePicker } from './datePicker';

describe('<str-date-picker> (#691)', () => {
  it('has a calendar button with a name, which says whether it chooses or changes the date', async () => {
    const picker = document.createElement('str-date-picker') as StrDatePicker;
    // As drawn once the library has loaded (it isn't, in a test DOM)
    picker._scope = { ready: true, render: (content) => content };
    document.body.append(picker);
    await picker.updateComplete;
    const names = () =>
      [...(picker.shadowRoot?.querySelectorAll('button[part="calendar-button"]') ?? [])].map(
        (b) => `${b.getAttribute('slot')}: ${b.getAttribute('aria-label')}`
      );
    expect(names()).toEqual(['calendar-icon: Choose Date', 'calendar-icon-open: Choose Date']);
    picker.value = '2026-12-23';
    await picker.updateComplete;
    expect(names()).toEqual(['calendar-icon: Change Date', 'calendar-icon-open: Change Date']);
    picker.remove();
  });

  it('keeps the focus on the button that closed the calendar (review 6482859972)', async () => {
    const picker = document.createElement('str-date-picker') as StrDatePicker;
    picker._scope = { ready: true, render: (content) => content };
    document.body.append(picker);
    await picker.updateComplete;
    const inner = picker.shadowRoot as ShadowRoot;
    const button = (slot: string) => inner.querySelector<HTMLElement>(`[slot="${slot}"]`);
    const close = () => {
      const library = inner.querySelector('igc-date-picker');
      library?.dispatchEvent(new CustomEvent('igcClosing'));
      // The library takes the open state's button out of its slot
      (inner.activeElement as HTMLElement | null)?.blur();
      library?.dispatchEvent(new CustomEvent('igcClosed'));
    };
    button('calendar-icon-open')?.focus();
    close();
    expect(inner.activeElement).toBe(button('calendar-icon'));
    // Closed another way (a day chosen, Escape): the library puts the focus itself
    (inner.activeElement as HTMLElement).blur();
    close();
    expect(inner.activeElement).toBeNull();
    picker.remove();
  });
});
