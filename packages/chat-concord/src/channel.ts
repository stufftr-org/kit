/** Reads one channel: what is written in it, and what its moderators took away */

import type {
  ChannelWindow,
  ConcordChannel,
  ConcordChannelSyncStatus,
} from '@applesauce/concord/client';
import type { Rumor } from '@stufftr/chat';
import { READ_KINDS } from './messages';
import { type Removal, removalOf } from './moderation';
import { type Stream, until } from './streams';

/** The most the client gives at once */
const PAGE = 128;
/** How far back it reads after a while away; older messages are on the device or aren't shown */
const PAGES = 8;

interface ChannelOptions {
  pubkey: string;
  onRumor: (rumor: Rumor) => void;
  /** All known so far, after a batch with new ones: what `onRumor` gave may be among what they removed */
  onRemovals: (removals: readonly Removal[]) => void;
}

export interface ChannelReader {
  /**
   * While `run` sends, the user's own events aren't passed on: the chat shows the message under
   * another id until it knows the final one.
   */
  sending: <T>(run: () => Promise<T>) => Promise<T>;
  stop: () => void;
}

type Before = ChannelWindow<Rumor>['next'];

const isUnderway = (activity: ConcordChannelSyncStatus['current']): boolean =>
  activity === 'queued' || activity === 'running';

/** How long an older page may take (ms); the next walk tries again */
const PAGE_MS = 30_000;

export function readChannel(channel: ConcordChannel, options: ChannelOptions): ChannelReader {
  const { pubkey, onRumor, onRemovals } = options;
  /** Passed on already, or held */
  const known = new Set<string>();
  const removals = new Map<string, Removal>();
  const held = new Map<string, Rumor>();
  let underway = 0;
  let stopped = false;

  const windowOf = (before?: Before): Stream<ChannelWindow<Rumor>> =>
    channel.timelineWindow$([{ kinds: READ_KINDS }], {
      limit: PAGE,
      ...(before ? { before } : {}),
    });

  const pass = (rumors: readonly Rumor[]): void => {
    const before = removals.size;
    for (const rumor of rumors) {
      const removal = removalOf(rumor);
      if (removal) removals.set(rumor.id, removal);
      if (underway > 0 && rumor.pubkey === pubkey) held.set(rumor.id, rumor);
      else onRumor(rumor);
    }
    if (removals.size > before) onRemovals([...removals.values()]);
  };

  /** The ones not in `before`, the oldest first */
  const passNew = (rows: readonly Rumor[], before: ReadonlySet<string>): void => {
    const fresh = rows.filter((r) => !before.has(r.id)).reverse();
    for (const { id } of fresh) known.add(id);
    pass(fresh);
  };

  let isWalking = false;
  let isAskedAgain = false;
  /**
   * The older messages, once: page after page from `next`. Live pages would all be worked out again
   * with every event of a community that is being read, which was most of the time its start took
   */
  const walk = async (from: Before): Promise<void> => {
    if (isWalking) {
      isAskedAgain = true;
      return;
    }
    isWalking = true;
    let before = from;
    for (let page = 1; page < PAGES && before && !stopped; page++) {
      const read = await until(windowOf(before), ({ provisional }) => !provisional, PAGE_MS);
      if (read && !stopped) passNew(read.rows, known);
      before = read?.next;
    }
    isWalking = false;
    if (!isAskedAgain || stopped) return;
    isAskedAgain = false;
    await walk(older);
  };

  /** Where the newest page ends; undefined: there is nothing older, or that isn't known yet */
  let older: Before;
  let shown: ReadonlySet<string> = new Set();
  const newest = windowOf().subscribe(({ rows, next, provisional }) => {
    if (stopped) return;
    // Not read to its end yet: it may be empty for a moment
    if (provisional) {
      passNew(rows, known);
      return;
    }
    const before = shown;
    shown = new Set(rows.map((r) => r.id));
    // Also one that was gone and is back, e.g. its author isn't banned anymore
    passNew(rows, before);
    const isFirst = !older;
    older = next;
    // So much came at once that some are older than this page
    const isGap = !rows.some((r) => before.has(r.id));
    if (older && (isFirst || isGap)) void walk(older);
  });
  // What the relays gave meanwhile may be older than the newest page
  const syncing: Stream<ConcordChannelSyncStatus> = channel.syncStatus$;
  const following = syncing.subscribe(({ current, history }) => {
    if (older && !isUnderway(current) && !isUnderway(history)) void walk(older);
  });

  const release = (): void => {
    if (underway > 0 || stopped) return;
    const own = [...held.values()];
    held.clear();
    pass(own);
  };

  return {
    sending: async (run) => {
      underway += 1;
      try {
        return await run();
      } finally {
        underway -= 1;
        // After the chat has put the message in place
        setTimeout(release, 0);
      }
    },
    stop: () => {
      stopped = true;
      newest.unsubscribe();
      following.unsubscribe();
    },
  };
}
