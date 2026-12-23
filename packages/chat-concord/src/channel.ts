/** Reads one channel: what is written in it, and what its moderators took away */

import type { ChannelWindow, ConcordChannel } from '@applesauce/concord/client';
import type { Rumor } from '@stufftr/chat';
import { READ_KINDS } from './messages';
import { type Removal, removalOf } from './moderation';

/** The most the client gives at once */
const PAGE = 128;
/** How far back it reads after a while away; older messages are on the device or aren't shown */
const PAGES = 8;

interface ChannelOptions {
  pubkey: string;
  onRumor: (rumor: Rumor) => void;
  /** All known so far, after each batch: what `onRumor` gave may be among what they removed */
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

export function readChannel(channel: ConcordChannel, options: ChannelOptions): ChannelReader {
  const { pubkey, onRumor, onRemovals } = options;
  const pages: Array<{ rows: readonly Rumor[]; stop: () => void }> = [];
  const removals = new Map<string, Removal>();
  const held = new Map<string, Rumor>();
  let underway = 0;
  let stopped = false;

  const stopFrom = (index: number): void => {
    for (const page of pages.splice(index)) page.stop();
  };

  const pass = (rumors: readonly Rumor[]): void => {
    for (const rumor of rumors) {
      const removal = removalOf(rumor);
      if (removal) removals.set(rumor.id, removal);
      if (underway > 0 && rumor.pubkey === pubkey) held.set(rumor.id, rumor);
      else onRumor(rumor);
    }
    // Each time: a relay may send the removal first, and the message after it would show again
    if (rumors.length > 0 && removals.size > 0) onRemovals([...removals.values()]);
  };

  const readPage = (index: number, before?: Before): void => {
    if (index >= PAGES) return;
    const page = { rows: [] as readonly Rumor[], stop: () => {} };
    pages[index] = page;
    const windows = channel.timelineWindow$([{ kinds: READ_KINDS }], {
      limit: PAGE,
      ...(before ? { before } : {}),
    });
    const subscription = windows.subscribe(({ rows, next }) => {
      if (stopped) return;
      const known = new Set(page.rows.map((r) => r.id));
      const isGap = !rows.some((r) => known.has(r.id));
      page.rows = rows;
      // Also one that was gone and is back, e.g. its author isn't banned anymore
      pass(rows.filter((r) => !known.has(r.id)).reverse());
      // Older ones: once, and again when so much came at once that some are between the two pages
      if (!next || (pages[index + 1] && !isGap)) return;
      stopFrom(index + 1);
      readPage(index + 1, next);
    });
    page.stop = () => subscription.unsubscribe();
  };
  readPage(0);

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
      stopFrom(0);
    },
  };
}
