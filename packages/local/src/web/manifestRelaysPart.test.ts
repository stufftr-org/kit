// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { manifestRelaysMode, relayAnswers, setRelayAnswer } from '../browser/manifestRelays';
import './localElement';

async function panel() {
  const local = document.createElement('str-post-local');
  document.body.append(local);
  await local.updateComplete;
  return local;
}

describe('"On this device": relays named by pages (#705)', () => {
  afterEach(() => {
    localStorage.clear();
    document.body.replaceChildren();
  });

  it('shows where values are kept, the mode and the answers, which can be changed', async () => {
    setRelayAnswer('wss://a.example', 'connect');
    const local = await panel();
    const shadow = local.shadowRoot as ShadowRoot;
    expect(shadow.querySelector('str-kept-settings')).not.toBeNull();
    const mode = shadow.querySelector('str-segmented');
    expect(mode?.getAttribute('value')).toBe('ask');
    mode?.dispatchEvent(new CustomEvent('str-segmented-change', { detail: { value: 'allow' } }));
    expect(manifestRelaysMode()).toBe('allow');
    await local.updateComplete;
    const list = shadow.querySelector('.manifest-relays str-tick-list') as HTMLElement & {
      items: Array<{ id: string; checked: boolean }>;
    };
    expect(list.items).toEqual([
      { id: 'wss://a.example', label: 'wss://a.example', checked: true },
    ]);
    list.dispatchEvent(
      new CustomEvent('change', { detail: { id: 'wss://a.example', checked: false } })
    );
    expect(relayAnswers()).toEqual({ 'wss://a.example': 'dont' });
  });
});
