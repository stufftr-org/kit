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
});
