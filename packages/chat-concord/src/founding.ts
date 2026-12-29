/**
 * Communities founded here start on Roles v2 (CORD-04 §2, #539 Q19): that is one change by the owner,
 * so it happens or it doesn't. Until it did, a community works with Concord's older roles, and the
 * switch is tried again: before the next change, and after a start.
 */

import type { ConcordCommunity } from '@applesauce/concord/client';
import type { ConcordStorage } from './storage';
import { type Stream, until } from './streams';

const KEY = 'stufftr:founded';
/** The library switches only once it knows the community's present state */
const CURRENT_MS = 10_000;

export interface Founded {
  add: (community: string) => Promise<void>;
  /** Switches the community if it was founded here and isn't yet. Never throws */
  finish: (community: ConcordCommunity) => Promise<void>;
}

export async function foundedHere(storage: ConcordStorage): Promise<Founded> {
  const waiting = new Set(JSON.parse((await storage.getItem(KEY)) ?? '[]') as string[]);
  const running = new Map<string, Promise<void>>();
  const save = (): Promise<void> => storage.setItem(KEY, JSON.stringify([...waiting]));

  const activate = async (community: ConcordCommunity): Promise<void> => {
    const current$: Stream<boolean> = community.authoritative$;
    if (!(await until(current$, (is) => is, CURRENT_MS))) return;
    await community.admin.activateRolesV2();
    waiting.delete(community.communityId);
    await save();
  };
  return {
    add: async (id) => {
      waiting.add(id);
      await save();
    },
    finish: async (community) => {
      const id = community.communityId;
      if (!waiting.has(id)) return;
      const run =
        running.get(id) ??
        activate(community)
          .catch(() => undefined)
          .finally(() => running.delete(id));
      running.set(id, run);
      await run;
    },
  };
}
