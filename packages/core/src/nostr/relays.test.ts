import { describe, expect, it } from 'vitest';
import { isPublicRelayUrl, publicRelayUrls } from './relays';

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
});
