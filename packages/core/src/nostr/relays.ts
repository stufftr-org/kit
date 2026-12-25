/**
 * @stufftr/core/nostr/relays - Relay URLs from a source that isn't trusted (#705): a spec from
 * relays names relays its page reads from, and only public `wss://` ones are asked. Not
 * `ws://`, not this device or its network (`localhost`, `127.0.0.1`, `192.168.…`, `.local`, …),
 * so opening a page never connects to them on the reader's behalf. The same for web addresses
 * content names to fetch from (`isPublicHttpsUrl`: a profile's media servers, an LNURL).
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

/** An IPv6 address on this device or its network: loopback, unspecified, unique local, link-local,
 * IPv4-compatible (`::7f00:1`) and IPv4-mapped (`::ffff:7f00:1`) ones of a local IPv4 */
function isLocalIpv6(host: string): boolean {
  const ip = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (!ip.includes(':')) return false;
  if (/^f[cd][0-9a-f]{2}:/.test(ip) || /^fe[89ab][0-9a-f]:/.test(ip)) return true;
  const mapped = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(ip);
  if (mapped?.[1] && mapped[2]) {
    const [high, low] = [Number.parseInt(mapped[1], 16), Number.parseInt(mapped[2], 16)];
    return isLocalIpv4(`${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`);
  }
  // ::, ::1 and the other IPv4-compatible forms all start with ::
  return ip.startsWith('::');
}

/** WHATWG URL parsing, as `new WebSocket(url)` does it; core has no DOM lib, every runtime has it */
type ParsedUrl = {
  protocol: string;
  username: string;
  password: string;
  hostname: string;
  port: string;
  pathname: string;
  search: string;
};
const parseUrl = (url: string): ParsedUrl | undefined => {
  const Url = (globalThis as { URL?: new (url: string) => ParsedUrl }).URL;
  try {
    return Url ? new Url(url.trim()) : undefined;
  } catch {
    return undefined;
  }
};

/**
 * A `wss://` URL as the relay is reached (#705): the host as the URL parser writes it (so
 * `wss://127.1`, `wss://0x7f.1` and `wss://[0::1]` read as the loopback they are), the port only if
 * not 443, the path without a trailing slash, no query or fragment. Undefined for another scheme,
 * credentials, or a URL that doesn't parse. Answers and lists of relays are kept by it, so
 * `wss://relay.example/` and `WSS://RELAY.EXAMPLE:443` are one relay. With `own`, for relays the user
 * or the app chose: `ws://` too, and the query is kept (some relays take settings in it)
 */
export function canonicalRelayUrl(url: string, { own = false } = {}): string | undefined {
  const parsed = parseUrl(url);
  if (!parsed || parsed.username || parsed.password) return undefined;
  if (parsed.protocol !== 'wss:' && !(own && parsed.protocol === 'ws:')) return undefined;
  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (!host) return undefined;
  const path = parsed.pathname.replace(/\/+$/, '');
  const query = own ? parsed.search : '';
  return `${parsed.protocol}//${host}${parsed.port ? `:${parsed.port}` : ''}${path}${query}`;
}

const hostOf = (canonical: string): string =>
  canonical.slice('wss://'.length).replace(/(:\d+)?(\/.*)?$/, '');

/** A host on the internet: a dotted name or an address, not this device or its network */
const isPublicHost = (host: string): boolean =>
  (host.includes('.') || host.startsWith('[')) &&
  !LOCAL_NAMES.test(host) &&
  !isLocalIpv4(host) &&
  !isLocalIpv6(host);

/** Whether a relay URL is a public `wss://` one (see the module's doc) */
export function isPublicRelayUrl(url: string): boolean {
  const canonical = canonicalRelayUrl(url);
  return canonical !== undefined && isPublicHost(hostOf(canonical));
}

/**
 * Whether a web address from content is a public `https://` one, read as `fetch` reads it (no
 * credentials, not this device or its network); with `onion`, an `http://` `.onion` too (LUD-06)
 */
export function isPublicHttpsUrl(url: string, { onion = false } = {}): boolean {
  const parsed = parseUrl(url);
  if (!parsed || parsed.username || parsed.password) return false;
  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (parsed.protocol === 'http:') return onion && host.endsWith('.onion');
  return parsed.protocol === 'https:' && isPublicHost(host);
}

/**
 * The public `wss://` relays of a list from a source that isn't trusted, each once in its canonical
 * form (`canonicalRelayUrl`); others left out
 */
export const publicRelayUrls = (urls: readonly unknown[]): string[] => [
  ...new Set(
    urls.flatMap((url) => {
      const canonical = typeof url === 'string' ? canonicalRelayUrl(url) : undefined;
      return canonical && isPublicRelayUrl(canonical) ? [canonical] : [];
    })
  ),
];

/** The relays of the user's own list, on their device or network too, each once (`own` above) */
export const ownRelayUrls = (urls: readonly unknown[]): string[] => [
  ...new Set(
    urls.flatMap((url) =>
      typeof url === 'string' ? (canonicalRelayUrl(url, { own: true }) ?? []) : []
    )
  ),
];
