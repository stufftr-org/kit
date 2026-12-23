// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import './keptData';
import type { StrKeptData } from './keptData';

describe('<str-kept-data> (review 6471350205)', () => {
  it('a switch that failed shows where the value still is', async () => {
    const element = document.createElement('str-kept-data') as StrKeptData;
    element.items = [{ key: 'p#/genre', on: false, reach: 'device' }];
    document.body.append(element);
    await element.updateComplete;
    const box = element.shadowRoot?.querySelector('input') as HTMLInputElement;
    box.checked = true;
    box.dispatchEvent(new Event('change'));
    // Moving it failed: the same items again, with why
    element.items = [{ key: 'p#/genre', on: false, reach: 'device' }];
    element.error = 'Not moved';
    await element.updateComplete;
    expect(box.checked).toBe(false);
    element.remove();
  });
});
