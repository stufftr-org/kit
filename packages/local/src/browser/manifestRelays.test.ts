// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  manifestRelaysMode,
  namedRelaysOnDevice,
  onManifestRelaysChange,
  relayAnswers,
  setManifestRelaysMode,
  setRelayAnswer,
} from './manifestRelays';

const named = ['wss://a.example', 'wss://b.example', 'wss://c.example'];

describe('relays named by pages (#705)', () => {
  afterEach(() => localStorage.clear());

  it('allows them all by default', () => {
    expect(manifestRelaysMode()).toBe('allow');
    expect(namedRelaysOnDevice(named)).toEqual({ connect: named, ask: [] });
  });

  it('with ask, uses those answered Connect and asks about the rest, per relay', () => {
    const listener = vi.fn();
    const stop = onManifestRelaysChange(listener);
    setManifestRelaysMode('ask');
    setRelayAnswer('wss://a.example', 'connect');
    setRelayAnswer('wss://b.example', 'dont');
    stop();
    expect(listener).toHaveBeenCalledTimes(3);
    expect(localStorage.getItem('stufftr:manifest-relays')).toBe('ask');
    expect(namedRelaysOnDevice(named)).toEqual({
      connect: ['wss://a.example'],
      ask: ['wss://c.example'],
    });
    setRelayAnswer('wss://b.example');
    expect(relayAnswers()).toEqual({ 'wss://a.example': 'connect' });
  });

  it('reads answers it didn’t write as none', () => {
    localStorage.setItem('stufftr:manifest-relays:answers', '{"wss://a.example":"yes"}');
    expect(relayAnswers()).toEqual({});
    localStorage.setItem('stufftr:manifest-relays:answers', 'not json');
    expect(relayAnswers()).toEqual({});
  });
});
