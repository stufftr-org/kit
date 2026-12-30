/**
 * Invitations to groups, kept until they are answered: by somebody the user knows they are joined by
 * themselves, by others the user is asked. Until then nothing goes out: the group's title and admins
 * are read from the invitation on this device, and its relays aren't connected to.
 */

import type { MarmotClient, MarmotGroup } from '@internet-privacy/marmot-ts';
import type { Conversation, Rumor, TransportContext } from '@stufftr/chat';
import { fail, ok, type Result } from '@stufftr/core/helpers/result';
import type { KeyValueStore } from './storage';

type Welcome = Parameters<MarmotClient['joinGroupFromWelcome']>[0]['welcomeRumor'];

interface InvitationsOptions {
  context: TransportContext;
  store: KeyValueStore<Rumor>;
  client: () => MarmotClient | undefined;
  /** A group was joined */
  joined: (group: MarmotGroup) => Promise<void>;
}

const NO_LONGER = 'This invitation can no longer be used. Ask them to invite you again.';

export function invitations({ context, store, client, joined }: InvitationsOptions) {
  const preview = async (c: MarmotClient, rumor: Rumor): Promise<Conversation | undefined> => {
    const { groupId, group } = await c.previewWelcome(rumor as unknown as Welcome);
    if (!groupId) return undefined;
    const { name, description, adminPubkeys = [], relays = [] } = group ?? {};
    return {
      id: `marmot:${groupId}`,
      transport: 'marmot',
      target: groupId,
      // The others are only known once the user has joined
      members: [...new Set([rumor.pubkey, ...adminPubkeys, context.pubkey])],
      admins: adminPubkeys,
      relays,
      ...(name ? { title: name } : {}),
      ...(description ? { about: description } : {}),
      invitedBy: rumor.pubkey,
      invitedAt: rumor.created_at,
    };
  };
  const join = (c: MarmotClient, rumor: Rumor): Promise<boolean> =>
    c
      .joinGroupFromWelcome({ welcomeRumor: rumor as unknown as Welcome })
      .then(async ({ group }) => {
        await joined(group);
        return true;
      })
      // Made for another device, or for keys this one no longer has
      .catch(() => false);

  const lookAt = async (c: MarmotClient, id: string): Promise<void> => {
    const rumor = await store.getItem(id);
    if (!rumor) return;
    const conversation = await preview(c, rumor);
    if (conversation) {
      // Added again to a group that is on this device: nothing to ask
      const isHere = await c.groups.has(conversation.target);
      const answer = isHere ? 'accepted' : await context.answerTo(conversation.id, rumor.pubkey);
      if (!answer) {
        context.onConversation(conversation);
        return;
      }
      if (answer === 'accepted') await join(c, rumor);
      else context.onLeft(conversation.id); // declined on another device
    }
    await store.removeItem(id);
  };

  // One after another: an invitation is joined once
  let working: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(run: () => Promise<T>): Promise<T> => {
    const done = working.then(run);
    working = done.catch(() => undefined);
    return done;
  };

  /** The invitations to this group, the newest first */
  const to = async (c: MarmotClient, group: string): Promise<Rumor[]> => {
    const found: Rumor[] = [];
    for (const id of await store.keys()) {
      const rumor = await store.getItem(id);
      if (rumor && (await preview(c, rumor))?.target === group) found.push(rumor);
    }
    return found.sort((a, b) => b.created_at - a.created_at);
  };

  return {
    keep: (rumor: Rumor) => store.setItem(rumor.id, rumor),
    /** Joins those that need no question, and shows the others */
    look: (): Promise<void> =>
      inTurn(async () => {
        const c = client();
        if (c) for (const id of await store.keys()) await lookAt(c, id);
      }),
    accept: (c: MarmotClient, { target }: Conversation): Promise<Result<void>> =>
      inTurn(async () => {
        const all = await to(c, target);
        for (const rumor of all) {
          if (!(await join(c, rumor))) continue;
          for (const { id } of all) await store.removeItem(id);
          return ok(undefined);
        }
        return fail(NO_LONGER);
      }),
    decline: (c: MarmotClient, { target }: Conversation): Promise<Result<void>> =>
      inTurn(async () => {
        for (const { id } of await to(c, target)) await store.removeItem(id);
        return ok(undefined);
      }),
  };
}
