/** NIP-28: public channels anyone can read and write. `target` is the channel's kind 40 event. */

import { newestOf } from '@stufftr/core/helpers/compare';
import { isEventId } from '@stufftr/core/helpers/hex';
import { fail, ok } from '@stufftr/core/helpers/result';
import { DELETION_KIND } from '@stufftr/core/nostr/event';
import { DEFAULT_RELAYS, fetchEvents } from '@stufftr/signer';
import { publicFiles } from '../files';
import { HIDE_KIND, MUTE_KIND, REACTION_KIND } from '../messages';
import { now } from '../rumor';
import type { ChatTransport, Conversation, TransportContext, TransportSession } from '../types';
import { readMetadata, signAndSend, watchAbout, watchMessages } from './publicEvents';

const NIP28_TEXT_KIND = 42;
const CREATE = 40;
const METADATA = 41;

export interface Nip28Options {
  relays?: readonly string[];
}

export function nip28Transport(options: Nip28Options = {}): ChatTransport {
  const relays = options.relays ?? DEFAULT_RELAYS;
  const connect = async (context: TransportContext): Promise<TransportSession> => {
    const conversation = (target: string, rest: Partial<Conversation>): Conversation => ({
      id: `nip28:${target}`,
      transport: 'nip28',
      target,
      members: [],
      relays,
      ...rest,
    });
    return {
      open: async (target, own) => {
        const at = own?.length ? own : relays;
        if (!isEventId(target)) return fail('Not a channel id');
        const events = await fetchEvents(
          [{ ids: [target] }, { kinds: [METADATA], '#e': [target] }],
          [...at],
          { waitForAll: true }
        );
        const created = events.find((e) => e.id === target && e.kind === CREATE);
        if (!created) return fail('Channel not found');
        // Only its creator changes a channel's details
        const newest = newestOf(
          events.filter((e) => e.kind === METADATA && e.pubkey === created.pubkey)
        );
        return ok(
          conversation(target, {
            ...readMetadata((newest ?? created).content),
            relays: at,
            admins: [created.pubkey],
          })
        );
      },
      create: async ({ title = '', about = '', relays: own }) => {
        const to = own ?? relays;
        const template = {
          kind: CREATE,
          created_at: now(),
          tags: [],
          content: JSON.stringify({ name: title, about, picture: '', relays: to }),
        };
        const sent = await signAndSend(template, to, context);
        return sent.success
          ? ok(conversation(sent.data.id, { title, about, relays: to, admins: [context.pubkey] }))
          : sent;
      },
      send: async (to, rumor) => {
        const sent = await signAndSend(rumor, to.relays ?? relays, context);
        return sent.success ? ok(undefined) : sent;
      },
      watch: (to) => {
        const about = watchAbout(to, [REACTION_KIND, DELETION_KIND], context);
        const stop = watchMessages(
          to,
          [
            { kinds: [NIP28_TEXT_KIND], '#e': [to.target], limit: 200 },
            { kinds: [HIDE_KIND, MUTE_KIND], authors: [context.pubkey], limit: 200 },
          ],
          {
            ...context,
            onMessage: (message) => {
              if (message.kind === NIP28_TEXT_KIND) about.add(message.id);
              context.onMessage(message);
            },
          }
        );
        return () => {
          stop();
          about.stop();
        };
      },
      files: publicFiles,
      stop: () => {},
    };
  };
  return {
    id: 'nip28',
    level: 'public',
    capabilities: {
      create: ['channel'],
      invite: false,
      files: true,
      reactions: true,
      disappearing: 'message',
    },
    textKind: NIP28_TEXT_KIND,
    tagsFor: (conversation, _pubkey, kind) =>
      kind === NIP28_TEXT_KIND
        ? [['e', conversation.target, conversation.relays?.[0] ?? '', 'root']]
        : [],
    connect,
  };
}
