/**
 * The account's backup in the browser (#499): what `local` itself keeps, as parts of the file
 * (`registerBackupPart`), and saving the file on the device.
 */

import { fromBase64, toBase64 } from '@stufftr/core/helpers/base64';
import { isObject } from '@stufftr/core/helpers/json';
import { ok, type Result } from '@stufftr/core/helpers/result';
import { type AccountSigner, pageSigner, type SignedEvent } from '@stufftr/signer';
import { saveFile } from '@stufftr/ui';
import {
  type BackupPart,
  type LoadedPart,
  loadBackup,
  registerBackupPart,
  saveBackup,
} from '../backup';
import { type OutboxItem, withState } from '../item';
import { LOCAL_KEEP_PREFIX } from '../keep';
import { isSafeSetting, type SettingValue } from '../settings';
import { localStorageSettings } from '../storageSettings';
import { deviceId } from './device';
import { browserOutbox } from './runner';
import { runningParts } from './running';

interface SavedFile {
  type: string;
  name?: string;
  data: string;
}
interface SavedItem {
  item: OutboxItem;
  files: Record<string, SavedFile>;
}

/** Why a loaded post waits: it may have been published since the file was saved */
const FROM_BACKUP = 'From a backup: send it if it isn’t published yet';

const entries = (value: unknown): [string, unknown][] =>
  isObject(value) ? Object.entries(value) : [];

async function saveEvents(pubkey: string): Promise<SignedEvent[] | undefined> {
  const found = await runningParts().cache?.store.query([{ authors: [pubkey] }]);
  return found?.success ? found.data : undefined;
}

async function loadEvents(pubkey: string, data: unknown): Promise<number> {
  const store = runningParts().cache?.store;
  if (!store) throw new Error('This page keeps no posts on the device');
  const own = (Array.isArray(data) ? data : []).filter(
    (event): event is SignedEvent => isObject(event) && event.pubkey === pubkey
  );
  const before = await store.query([{ authors: [pubkey] }]);
  const known = new Set(before.success ? before.data.map((event) => event.id) : []);
  // The store checks each signature, and keeps the newer version of a replaceable event
  for (const event of own) if (!known.has(event.id)) await store.publish(event);
  const after = await store.query([{ authors: [pubkey] }]);
  return after.success ? after.data.filter((event) => !known.has(event.id)).length : 0;
}

async function saveItems(pubkey: string): Promise<SavedItem[]> {
  const outbox = browserOutbox();
  const saved: SavedItem[] = [];
  for (const item of await outbox.list(pubkey)) {
    const files: Record<string, SavedFile> = {};
    for (const { fileKey } of item.uploads) {
      const file = await outbox.file(fileKey);
      if (!file) continue;
      const data = toBase64(new Uint8Array(await file.arrayBuffer()));
      files[fileKey] = {
        type: file.type,
        ...(file instanceof File ? { name: file.name } : {}),
        data,
      };
    }
    saved.push({ item, files });
  }
  return saved;
}

const fileOf = ({ type, name, data }: SavedFile): Blob =>
  name === undefined
    ? new Blob([fromBase64(data)], { type })
    : new File([fromBase64(data)], name, { type });

async function loadItems(pubkey: string, data: unknown): Promise<number> {
  const outbox = browserOutbox();
  const known = new Set((await outbox.list(pubkey)).map((item) => item.id));
  let added = 0;
  for (const { item, files } of (Array.isArray(data) ? data : []) as SavedItem[]) {
    if (item?.pubkey !== pubkey || known.has(item.id)) continue;
    const here = Object.entries(files ?? {});
    // Nothing is sent by loading a file: the user sends it from the outbox
    const waits = item.state === 'draft' ? item : withState(item, 'failed', { error: FROM_BACKUP });
    await outbox.add(
      here.length > 0 ? { ...waits, device: deviceId() } : waits,
      Object.fromEntries(here.map(([key, file]) => [key, fileOf(file)]))
    );
    added += 1;
  }
  return added;
}

/**
 * Where this browser keeps settings and pages' values, also passwords and keys: the file is as
 * private as sync is. The chats' are in the chats' part; a Nostr secret key never goes in
 */
const SETTING_PREFIXES = ['stufftr:setting:', LOCAL_KEEP_PREFIX];
const goesIn = (name: string, value: SettingValue): boolean =>
  !name.startsWith('chat:') && isSafeSetting(name, value);

async function saveSettings(): Promise<Record<string, Record<string, SettingValue>>> {
  const saved: Record<string, Record<string, SettingValue>> = {};
  for (const prefix of SETTING_PREFIXES) {
    const all = Object.entries(await localStorageSettings(prefix).all());
    saved[prefix] = Object.fromEntries(all.filter(([name, value]) => goesIn(name, value)));
  }
  return saved;
}

async function loadSettings(_pubkey: string, data: unknown): Promise<number> {
  let added = 0;
  for (const [prefix, values] of entries(data)) {
    if (!SETTING_PREFIXES.includes(prefix)) continue;
    const store = localStorageSettings(prefix);
    const here = await store.all();
    for (const [name, value] of entries(values) as [string, SettingValue][]) {
      if (name in here || !goesIn(name, value)) continue;
      const set = await store.set(name, value);
      if (!set.success) throw set.error;
      added += 1;
    }
  }
  return added;
}

const LOCAL_PARTS: readonly BackupPart[] = [
  { id: 'events', label: 'Your posts', save: saveEvents, restore: loadEvents },
  { id: 'outbox', label: 'Drafts and posts not sent yet', save: saveItems, restore: loadItems },
  { id: 'settings', label: 'Settings of this browser', save: saveSettings, restore: loadSettings },
];

/** Adds what `local` keeps to the backup: own posts, drafts and waiting posts, settings */
export function registerLocalBackup(): void {
  for (const part of LOCAL_PARTS) registerBackupPart(part);
}

/** Saves the account's backup file on the device, named with the account and the date */
export async function downloadBackup(pubkey: string): Promise<Result<void>> {
  registerLocalBackup();
  const file = await saveBackup(pubkey);
  if (!file.success) return file;
  const day = new Date().toISOString().slice(0, 10);
  saveFile(new Blob([file.data]), `stufftr-${pubkey.slice(0, 8)}-${day}.backup`);
  return ok(undefined);
}

/** Loads a backup file the user chose into the same account; the signer opens it */
export async function loadBackupFile(
  pubkey: string,
  file: Blob,
  signer: Pick<AccountSigner, 'nip44'> = pageSigner({
    cantEncrypt: "Your signer can't open the file (NIP-44)",
  })
): Promise<Result<LoadedPart[]>> {
  registerLocalBackup();
  return loadBackup(pubkey, signer, new Uint8Array(await file.arrayBuffer()));
}
