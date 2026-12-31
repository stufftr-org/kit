import { knownPublicKey, onKnownPublicKeyChange } from '@stufftr/signer';
import { isSpaceOpen, nextStep, nowSeconds, type OutboxItem, type RunConditions } from '../item';
import { onSpacesChange } from '../private/spaces';
import { onConnectionChange } from './connection';
import { browserOutbox, onOutboxItemsChange, outboxConditions, outboxItems } from './runner';

/**
 * How many of the user's posts and drafts wait on this device. 0 while the page doesn't know who
 * they are: showing a number never makes the signer ask.
 */
export async function waitingCount(): Promise<number> {
  const pubkey = knownPublicKey();
  const items = pubkey ? await browserOutbox().list(pubkey) : [];
  return items.filter((item) => item.state !== 'published').length;
}

/** What a post waits for: its time, its private space being open here, or Wi-Fi for its files */
type WaitReason = 'time' | 'space' | 'wifi';

/** The user's posts that aren't out yet, by why; drafts aren't among them */
export interface WaitingPosts {
  /** How many wait, for each reason that holds any back */
  waiting: Readonly<Partial<Record<WaitReason, number>>>;
  /** When the next timed one is sent (unix seconds) */
  nextAt?: number;
  /** How many couldn't be sent: they wait for the user */
  failed: number;
}

/** Why it waits; undefined: it's a draft, on its way, or failed */
function waitReason(item: OutboxItem, conditions: RunConditions): WaitReason | undefined {
  if (nextStep(item, conditions) !== 'wait') return undefined;
  if (!isSpaceOpen(item, conditions.spaces)) return 'space';
  const isTimed = item.sendAt !== undefined && item.sendAt > (conditions.now ?? nowSeconds());
  return isTimed ? 'time' : 'wifi';
}

/** Which of these items wait, and why */
export function waitingAmong(
  items: readonly OutboxItem[],
  conditions: RunConditions = {}
): WaitingPosts {
  const waiting: Partial<Record<WaitReason, number>> = {};
  const times: number[] = [];
  for (const item of items) {
    const reason = waitReason(item, conditions);
    if (!reason) continue;
    waiting[reason] = (waiting[reason] ?? 0) + 1;
    if (reason === 'time' && item.sendAt !== undefined) times.push(item.sendAt);
  }
  return {
    waiting,
    ...(times.length > 0 ? { nextAt: Math.min(...times) } : {}),
    failed: items.filter(({ state }) => state === 'failed').length,
  };
}

/**
 * Tells which of the user's posts wait and why, now and whenever that changes. The signer is never
 * asked: while the page doesn't know who the user is, all that waits in this browser counts, as all
 * of it is sent then (`asks: false` of `startOutboxRunner`)
 */
export function watchWaitingPosts(listener: (posts: WaitingPosts) => void): () => void {
  let last = 0;
  const read = async (): Promise<void> => {
    const turn = ++last;
    const items = await outboxItems(knownPublicKey()).catch(() => []);
    // A later look has begun, or the watching ended
    if (turn === last) listener(waitingAmong(items, outboxConditions()));
  };
  const look = () => void read();
  const stops = [
    onOutboxItemsChange(look),
    onKnownPublicKeyChange(look),
    onSpacesChange(look),
    onConnectionChange(look),
  ];
  look();
  return () => {
    last++;
    for (const stop of stops) stop();
  };
}
