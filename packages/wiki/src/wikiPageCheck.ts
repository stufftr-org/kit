/**
 * The wiki's check before publishing (Q23 on #698): a new page whose `d` another entity already
 * uses is refused, since in NIP-54 events with the same `d` are versions of one topic and the new
 * page would merge into it. Editing a page (a new version) isn't checked. When too few relays
 * answer, it can't tell: `unknown`, which doesn't refuse (`StrPost` asks the author; headless
 * publishing goes ahead with a warning). `StrWikiSlug` asks the same (`checkEntityDTag`) while the
 * author types, and offers a detail that tells the pages apart.
 */

import type { UnsignedNostrEvent } from '@stufftr/core/nostr/event';
import { dTagOf } from '@stufftr/core/nostr/tags';
import type { KindCheckContext, KindCheckResult } from '@stufftr/plugins/kindPublishers';
import { checkEntityDTag } from './fetch';
import { DEFAULT_WIKI_RELAYS } from './nip54';

/** What the check says; an app registers `wikiPageCheck(messages)` again to translate it */
export interface WikiCheckMessages {
  /** Another entity has the page's `d` */
  taken: (dTag: string) => string;
  /** Too few relays answered to tell */
  unknown: (dTag: string) => string;
}

export const DEFAULT_WIKI_CHECK_MESSAGES: WikiCheckMessages = {
  taken: (dTag) =>
    `"${dTag}" is already used by another entity: add a detail that tells them apart.`,
  unknown: (dTag) =>
    `Couldn't check whether "${dTag}" is taken (too few relays answered); publishing may add a version to another entity.`,
};

/** The check of a wiki page's event (see the module's notes) */
export const wikiPageCheck =
  (messages: WikiCheckMessages = DEFAULT_WIKI_CHECK_MESSAGES) =>
  async (event: UnsignedNostrEvent, context: KindCheckContext): Promise<KindCheckResult> => {
    if (context.editing) return undefined;
    const dTag = dTagOf(event);
    if (!dTag) return undefined;
    const relays = context.relays?.length ? [...context.relays] : DEFAULT_WIKI_RELAYS;
    const status = await checkEntityDTag(dTag, relays).catch(() => 'unknown' as const);
    if (status === 'taken') return { refused: messages.taken(dTag) };
    return status === 'unknown' ? { unknown: messages.unknown(dTag) } : undefined;
  };
