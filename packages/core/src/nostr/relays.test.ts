import { describe, expect, it } from 'vitest';
import { canonicalRelayUrl, isPublicHttpsUrl, isPublicRelayUrl, publicRelayUrls } from './relays';

describe('relays from a source that isn’t trusted (#705)', () => {
  it('keeps public wss relays', () => {
    expect(isPublicRelayUrl('wss://relay.damus.io')).toBe(true);
    expect(isPublicRelayUrl('wss://nos.lol/')).toBe(true);
    expect(isPublicRelayUrl('wss://[2001:db8::1]')).toBe(true);
  });

  it('leaves out ws, this device, its network and what isn’t a URL', () => {
    for (const url of [
      'ws://relay.damus.io',
      'https://relay.damus.io',
      'wss://localhost:7777',
      'wss://127.0.0.1',
      'wss://10.0.0.2',
      'wss://172.20.1.1',
      'wss://192.168.1.10:8080',
      'wss://169.254.1.1',
      'wss://100.64.0.1',
      'wss://0.0.0.0',
      'wss://[::1]',
      'wss://[fd00::1]',
      'wss://[fe80::1]',
      'wss://[::ffff:127.0.0.1]',
      'wss://printer.local',
      'wss://nas.home',
      'wss://intranet',
      'wss://user:pw@relay.example.com',
      'not a url',
    ])
      expect(isPublicRelayUrl(url), url).toBe(false);
    expect(publicRelayUrls(['wss://nos.lol', 'ws://127.0.0.1', 3])).toEqual(['wss://nos.lol']);
  });

  it('reads other notations of this device as the URL parser does (#705 review)', () => {
    for (const url of [
      'wss://127.1/',
      'wss://0177.0.0.1/',
      'wss://0x7f.1/',
      'wss://2130706433/',
      'wss://[0:0:0:0:0:0:0:1]/',
      'wss://[0::1]/',
      'wss://[0:0:0:0:0:0:0:0]/',
      'wss://[0:0:0:0:0:ffff:7f00:1]/',
      'wss://[::ffff:192.168.1.1]/',
    ])
      expect(isPublicRelayUrl(url), url).toBe(false);
    expect(isPublicRelayUrl('wss://[::ffff:8.8.8.8]')).toBe(true);
  });

  it('keeps each relay once, in one form', () => {
    expect(canonicalRelayUrl('WSS://Relay.Example:443/')).toBe('wss://relay.example');
    expect(canonicalRelayUrl('wss://relay.example:7447/nostr/?x=1#y')).toBe(
      'wss://relay.example:7447/nostr'
    );
    expect(
      publicRelayUrls(['wss://relay.example', 'wss://relay.example/', 'wss://relay.example/?1'])
    ).toEqual(['wss://relay.example']);
  });
});

describe('isPublicHttpsUrl (#705 review)', () => {
  it('takes public https addresses, and http .onion ones when asked', () => {
    expect(isPublicHttpsUrl('https://example.com/pay')).toBe(true);
    for (const url of [
      'http://example.com',
      'https://127.1/',
      'https://[::1]/',
      'https://u:p@example.com',
      'https://router.lan',
      'nope',
    ])
      expect(isPublicHttpsUrl(url)).toBe(false);
    expect(isPublicHttpsUrl('http://abc.onion/pay')).toBe(false);
    expect(isPublicHttpsUrl('http://abc.onion/pay', { onion: true })).toBe(true);
  });
});
