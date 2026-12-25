// An nsite's URL (NIP-5A): a named site's host is the pubkey in base36 (50 chars) and its d tag,
// the root site's is the npub. Used by nsite-deploy.yml, and by nsite.yml to point the docs site at
// the kit site's CDN bundle before either is deployed.
//   node scripts/nsiteUrl.mjs <pubkey: npub or hex> [name] [gateway, default nsite.lol]

const CHARS = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';

/** The pubkey as 64 hex characters, from an npub or hex */
const hexOf = (key) =>
  key.startsWith('npub1')
    ? BigInt(
        `0b${[...key.slice(5, -6)]
          .map((c) => CHARS.indexOf(c).toString(2).padStart(5, '0'))
          .join('')
          .slice(0, 256)}`
      )
        .toString(16)
        .padStart(64, '0')
    : key.toLowerCase();

/** bech32 (BIP-173) of the 32 bytes, prefix npub */
const npubOf = (hex) => {
  const bytes = hex.match(/../g).map((b) => Number.parseInt(b, 16));
  const words = [];
  let acc = 0;
  let bits = 0;
  for (const b of bytes) {
    acc = (acc << 8) | b;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      words.push((acc >> bits) & 31);
    }
  }
  if (bits) words.push((acc << (5 - bits)) & 31);
  const polymod = (values) => {
    const G = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
    let c = 1;
    for (const x of values) {
      const top = c >> 25;
      c = ((c & 0x1ffffff) << 5) ^ x;
      for (let i = 0; i < 5; i++) if ((top >> i) & 1) c ^= G[i];
    }
    return c;
  };
  const hrp = [...'npub'].map((ch) => ch.charCodeAt(0));
  const mod =
    polymod([...hrp.map((x) => x >> 5), 0, ...hrp.map((x) => x & 31), ...words, 0, 0, 0, 0, 0, 0]) ^
    1;
  const sum = [0, 1, 2, 3, 4, 5].map((i) => (mod >> (5 * (5 - i))) & 31);
  return `npub1${[...words, ...sum].map((w) => CHARS[w]).join('')}`;
};

/** The host of a named site (`name`), else of the key's root site */
const hostOf = (key, name) => {
  if (name)
    return `${BigInt(`0x${hexOf(key)}`)
      .toString(36)
      .padStart(50, '0')}${name}`;
  return key.startsWith('npub1') ? key : npubOf(key);
};

export const nsiteUrl = (key, name = '', gateway = 'nsite.lol') =>
  `https://${hostOf(key, name)}.${gateway || 'nsite.lol'}/`;

if (import.meta.url === `file://${process.argv[1]}`) {
  const [key, name, gateway] = process.argv.slice(2);
  if (!key) {
    console.error('usage: node scripts/nsiteUrl.mjs <pubkey> [name] [gateway]');
    process.exit(1);
  }
  console.log(nsiteUrl(key, name, gateway));
}
