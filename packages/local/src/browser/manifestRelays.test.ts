// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  manifestRelaysMode,
  namedRelaysOnDevice,
  onManifestRelaysChange,
  relayAnswers,
  setManifestRelaysMode,
  setRelayAnswer,
  setRelayAnswers,
} from './manifestRelays';

const named = ['wss://a.example', 'wss://b.example', 'wss://c.example'];

describe('relays named by pages (#705)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('asks by default, except about those the site lists; allow is a stored choice', () => {
    expect(manifestRelaysMode()).toBe('ask');
    expect(namedRelaysOnDevice(named)).toEqual({ mode: 'ask', connect: [], ask: named });
    expect(namedRelaysOnDevice(named, ['wss://B.example/'])).toEqual({
      mode: 'ask',
      connect: ['wss://b.example'],
      ask: ['wss://a.example', 'wss://c.example'],
    });
    setManifestRelaysMode('allow');
    expect(localStorage.getItem('stufftr:manifest-relays')).toBe('allow');
    expect(namedRelaysOnDevice(named)).toEqual({ mode: 'allow', connect: named, ask: [] });
  });

  it('what storage refuses lasts for the visit', () => {
    const full = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    expect(setRelayAnswer('wss://a.example', 'connect')).toBe(false);
    expect(namedRelaysOnDevice(named).connect).toEqual(['wss://a.example']);
    expect(setManifestRelaysMode('allow')).toBe(false);
    expect(manifestRelaysMode()).toBe('allow');
    full.mockRestore();
    expect(setManifestRelaysMode('ask')).toBe(true);
    expect(setRelayAnswers({ 'wss://a.example': undefined })).toBe(true);
    expect(localStorage.getItem('stufftr:manifest-relays')).toBe('ask');
    expect(relayAnswers()).toEqual({});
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
      mode: 'ask',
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

  it('keeps answers by the relay’s canonical URL, several at once', () => {
    setManifestRelaysMode('ask');
    setRelayAnswers({ 'WSS://A.Example:443/': 'connect', 'wss://b.example/?x': 'dont' });
    expect(relayAnswers()).toEqual({ 'wss://a.example': 'connect', 'wss://b.example': 'dont' });
    expect(namedRelaysOnDevice(['wss://a.example/', 'wss://b.example', 'wss://c.example'])).toEqual(
      {
        mode: 'ask',
        connect: ['wss://a.example'],
        ask: ['wss://c.example'],
      }
    );
  });
});
