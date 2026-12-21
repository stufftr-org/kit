// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import './keepPrompt';
import './keptData';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('<str-keep-prompt>', () => {
  it('shows .question and fires str-keep-answer, then clears it', async () => {
    const el = document.createElement('str-keep-prompt');
    document.body.append(el);
    el.question = { kind: 'consent', reach: 'community', group: 'Jazz club', label: 'Your genre' };
    await el.updateComplete;
    const confirm = el.shadowRoot?.querySelector('str-confirm-dialog');
    expect(confirm?.message).toBe(
      'Your genre would be kept in the group space of Jazz club. Members of Jazz club will see this.'
    );
    const answers: unknown[] = [];
    el.addEventListener('str-keep-answer', (e) => answers.push(e.detail.answer));
    confirm?.dispatchEvent(new CustomEvent('str-confirm'));
    expect(answers).toEqual(['target']);
    expect(el.question).toBeUndefined();
  });

  it('answers nothing when it leaves while asking', () => {
    const el = document.createElement('str-keep-prompt');
    document.body.append(el);
    el.question = { kind: 'move', reach: 'devices', count: 2 };
    const answers: unknown[] = [];
    el.addEventListener('str-keep-answer', (e) => answers.push(e.detail.answer));
    el.remove();
    expect(answers).toEqual([undefined]);
  });
});

describe('<str-kept-data>', () => {
  it('lists .items and fires str-kept-change from a switch', async () => {
    const el = document.createElement('str-kept-data');
    el.items = [{ key: 'page#/genre', label: 'Genre', on: true, reach: 'devices' }];
    document.body.append(el);
    await el.updateComplete;
    expect(el.shadowRoot?.textContent).toContain('Genre');
    expect(el.shadowRoot?.textContent).toContain('Synced to your devices');
    const changes: unknown[] = [];
    el.addEventListener('str-kept-change', (e) => changes.push(e.detail));
    const box = el.shadowRoot?.querySelector('input[type="checkbox"]') as HTMLInputElement;
    box.checked = false;
    box.dispatchEvent(new Event('change'));
    expect(changes).toEqual([{ key: 'page#/genre', on: false }]);
  });
});
