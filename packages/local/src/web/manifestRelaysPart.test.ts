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
    const [mode, answer] = [...shadow.querySelectorAll('str-segmented')];
    expect(mode?.getAttribute('value')).toBe('allow');
    mode?.dispatchEvent(new CustomEvent('str-segmented-change', { detail: { value: 'ask' } }));
    expect(manifestRelaysMode()).toBe('ask');
    answer?.dispatchEvent(new CustomEvent('str-segmented-change', { detail: { value: 'dont' } }));
    expect(relayAnswers()).toEqual({ 'wss://a.example': 'dont' });
    await local.updateComplete;
    shadow.querySelector<HTMLButtonElement>('.manifest-relays button.str-text')?.click();
    await local.updateComplete;
    expect(relayAnswers()).toEqual({});
    expect(shadow.querySelectorAll('.manifest-relays li')).toHaveLength(0);
  });
});
