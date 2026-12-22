/**
 * @stufftr/core/nostr/relays - Relay URLs from a source that isn't trusted (#705): a spec from
 * relays names relays its page reads from, and only public `wss://` ones are asked. Not
 * `ws://`, not this device or its network (`localhost`, `127.0.0.1`, `192.168.…`, `.local`, …),
 * so opening a page never connects to them on the reader's behalf.
 */

const LOCAL_NAMES = /(^|\.)(localhost|local|internal|lan|home|intranet)$/i;

/** An IPv4 address on this device or its network (loopback, private, link-local, CGNAT, 0/8) */
function isLocalIpv4(host: string): boolean {
  const parts = host.split('.').map(Number);
  if (parts.length !== 4 || parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255))
    return false;
  const [a = 0, b = 0] = parts;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127)
  );
}

/** An IPv6 address on this device or its network (loopback, unique local, link-local, mapped) */
function isLocalIpv6(host: string): boolean {
  const ip = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (!ip.includes(':')) return false;
  if (ip === '::' || ip === '::1') return true;
  if (/^f[cd][0-9a-f]{2}:/.test(ip) || /^fe[89ab][0-9a-f]:/.test(ip)) return true;
  const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  return mapped?.[1] ? isLocalIpv4(mapped[1]) : ip.startsWith('::ffff:');
}

/** A `wss://` URL's host (an IPv6 one in brackets), without credentials; undefined otherwise */
function wssHost(url: string): string | undefined {
  const authority = /^wss:\/\/([^/?#]*)/i.exec(url.trim())?.[1];
  if (!authority || authority.includes('@')) return undefined;
  const host = authority.startsWith('[')
    ? authority.slice(0, authority.indexOf(']') + 1)
    : authority.replace(/:\d*$/, '');
  return host && !/[\s\\]/.test(host) ? host.toLowerCase().replace(/\.$/, '') : undefined;
}

/** Whether a relay URL is a public `wss://` one (see the module's doc) */
export function isPublicRelayUrl(url: string): boolean {
  const host = wssHost(url);
  if (!host || (!host.includes('.') && !host.startsWith('['))) return false;
  return !LOCAL_NAMES.test(host) && !isLocalIpv4(host) && !isLocalIpv6(host);
}

/** The public `wss://` relays of a list from a source that isn't trusted; others left out */
export const publicRelayUrls = (urls: readonly unknown[]): string[] =>
  urls.filter((url): url is string => typeof url === 'string' && isPublicRelayUrl(url));
