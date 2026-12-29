/** A device's groups and keys as text, so another browser can take them over */

import { addToDatabase, type DatabaseRows, readDatabase } from './database';
import type { MarmotStorage } from './storage';

/**
 * In front of the JSON: the marmot-ts version this format came with. It changes only when the format
 * does, not with each version. An app that doesn't know it can't parse the text, so it fails there
 * and the keys stay for a newer one, instead of being taken and lost. A text without it is from 0.9.
 */
const FORMAT = 'marmot-ts-0.10:';

type Packed = { $bytes: string } | { $int: string };

const toBase64 = (data: Uint8Array): string => {
  let text = '';
  for (const byte of data) text += String.fromCharCode(byte);
  return btoa(text);
};
const fromBase64 = (text: string): Uint8Array =>
  Uint8Array.from(atob(text), (char) => char.charCodeAt(0));

/** Stores hold bytes and bigints, which JSON doesn't */
const replace = (value: unknown): unknown => {
  if (value instanceof Uint8Array) return { $bytes: toBase64(value) } satisfies Packed;
  if (typeof value === 'bigint') return { $int: String(value) } satisfies Packed;
  if (Array.isArray(value)) return value.map(replace);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, v]) => [key, replace(v)]));
  }
  return value;
};
const revive = (_key: string, value: unknown): unknown => {
  const packed = value as Partial<{ $bytes: string; $int: string }> | null;
  if (typeof packed?.$bytes === 'string') return fromBase64(packed.$bytes);
  return typeof packed?.$int === 'string' ? BigInt(packed.$int) : value;
};

interface PackedDevice {
  stores: Stores;
  /** Missing from a device with marmot-ts 0.9: its groups are in `stores` */
  database?: DatabaseRows;
}
type Stores = Record<string, Array<[string, unknown]>>;

/** The database and the stores `names` */
export async function packDevice(
  storage: MarmotStorage,
  names: readonly string[]
): Promise<string> {
  const stores: Stores = {};
  for (const name of names) {
    const store = storage<unknown>(name);
    stores[name] = await Promise.all(
      (await store.keys()).map(
        async (key): Promise<[string, unknown]> => [key, await store.getItem(key)]
      )
    );
  }
  const packed: PackedDevice = { stores, database: await readDatabase(storage.database) };
  return FORMAT + JSON.stringify(replace(packed));
}

const parse = (text: string): PackedDevice =>
  text.startsWith(FORMAT)
    ? (JSON.parse(text.slice(FORMAT.length), revive) as PackedDevice)
    : { stores: JSON.parse(text, revive) as Stores };

/** Adds what isn't there yet: this device keeps its own keys */
export async function unpackDevice(
  storage: MarmotStorage,
  names: readonly string[],
  text: string
): Promise<void> {
  const { stores, database } = parse(text);
  for (const name of names) {
    const store = storage<unknown>(name);
    const here = new Set(await store.keys());
    for (const [key, value] of stores[name] ?? []) {
      if (!here.has(key)) await store.setItem(key, value);
    }
  }
  if (database) await addToDatabase(storage.database, database);
}
