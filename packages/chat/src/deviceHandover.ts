/**
 * The chat keys of a browser the user signed out of: they wait in the user's own synced copy, for
 * one browser to take over. Two browsers with the same keys would break the chats (Marmot).
 */

import { bytesToHex } from '@stufftr/core/helpers/hex';
import type { Result } from '@stufftr/core/helpers/result';
import type { Chat } from './chat';
import type { HistoryLog } from './historyLog';

/** How long another browser's claim to the keys counts (s), and how long claims may take (ms) */
const CLAIM_AGE = 120;
const CLAIM_WAIT_MS = 4_000;

/** A device's keys waiting to be taken: its parts are entries of their own */
interface Waiting {
  parts: number;
  /** Its chats: a browser that has one of them has keys of its own */
  groups: readonly string[];
  at: number;
  taken?: boolean;
}

export const random = (length: number): string =>
  bytesToHex(crypto.getRandomValues(new Uint8Array(length)));

export interface DeviceHandover {
  /** Takes over keys that wait, if this browser has none for their chats; true when it did */
  take: () => Promise<boolean>;
  /** Leaves this browser's keys for the next one; true once a relay has everything */
  give: (device: string, groups: readonly string[]) => Promise<boolean>;
}

export function deviceHandover(
  chat: Chat,
  log: HistoryLog,
  put: (name: string, value: unknown) => Promise<Result<void>>,
  /** How long claims may take (ms); shorter in tests */
  waitMs = CLAIM_WAIT_MS
): DeviceHandover {
  const waiting = async () =>
    (await log.entries())
      .flatMap(({ name, value }) =>
        name.startsWith('device/')
          ? [{ id: name.slice('device/'.length), waiting: value as Waiting }]
          : []
      )
      .filter((d) => !d.waiting.taken && !d.waiting.groups.some((g) => chat.conversation(g)))
      .sort((a, b) => b.waiting.at - a.waiting.at);

  /** Two browsers may want the same keys at once: the first claim wins */
  const isFirst = async (id: string, me: string, now: number): Promise<boolean> => {
    const prefix = `claim/${id}/`;
    const [first] = (await log.entries())
      .filter((e) => e.name.startsWith(prefix) && Number(e.value) > now - CLAIM_AGE)
      .map((e) => ({ by: e.name.slice(prefix.length), at: Number(e.value) }))
      .sort((a, b) => a.at - b.at || (a.by < b.by ? -1 : 1));
    return first?.by === me && (await waiting()).some((w) => w.id === id);
  };

  const takeOver = async (id: string, device: Waiting): Promise<boolean> => {
    const entries = new Map((await log.entries()).map((e) => [e.name, e.value]));
    const names = Array.from({ length: device.parts }, (_, i) => `device-part/${id}/${i}`);
    const texts = names.map((name) => entries.get(name));
    if (texts.some((text) => typeof text !== 'string')) return false; // not all here yet
    // Marked first: keys used by two browsers would break the chats
    await put(`device/${id}`, { ...device, taken: true });
    const taken = await chat.unpack(texts.join(''));
    if (!taken.success) {
      await put(`device/${id}`, device);
      return false;
    }
    for (const name of names) await put(name, null);
    return true;
  };

  /** Takes over the keys of a browser the user signed out of */
  const claim = async (id: string, device: Waiting): Promise<boolean> => {
    let isTaken = false;
    const now = Math.floor(Date.now() / 1000);
    const me = random(8);
    await put(`claim/${id}/${me}`, now);
    if (await log.synced()) {
      await new Promise((resolve) => setTimeout(resolve, waitMs));
      if (await isFirst(id, me, now)) isTaken = await takeOver(id, device);
    }
    await put(`claim/${id}/${me}`, 0);
    return isTaken;
  };

  return {
    take: async () => {
      const [device] = await waiting();
      return device ? claim(device.id, device.waiting) : false;
    },
    give: async (device, groups) => {
      const id = random(8);
      const texts = device.match(/[\s\S]{1,40000}/g) ?? [];
      for (const [i, text] of texts.entries()) {
        if (!(await put(`device-part/${id}/${i}`, text)).success) return false;
      }
      const waits: Waiting = {
        parts: texts.length,
        groups,
        at: Math.floor(Date.now() / 1000),
      };
      if (!(await put(`device/${id}`, waits)).success) return false;
      if (await log.synced()) return true;
      await put(`device/${id}`, { ...waits, taken: true }); // the keys stay here
      return false;
    },
  };
}
