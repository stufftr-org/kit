/**
 * NIP-29: groups a relay hosts and moderates. `target` is `relay'group`, e.g.
 * `groups.example.com'pizza`. Messages are kind 9 events on that relay.
 */

import { newestOf } from '@stufftr/core/helpers/compare';
import { fail, ok } from '@stufftr/core/helpers/result';
import { DELETION_KIND } from '@stufftr/core/nostr/event';
import { publicRelayUrls } from '@stufftr/core/nostr/relays';
import { fetchEvents, type SignedEvent } from '@stufftr/signer';
import { publicFiles } from '../files';
import { REACTION_KIND } from '../messages';
import { now } from '../rumor';
import type { ChatTransport, Conversation, TransportContext, TransportSession } from '../types';
import { signAndSend, watchMessages } from './publicEvents';

export const NIP29_TEXT_KIND = 9;
const JOIN = 9021;
const LEAVE = 9022;
const PUT_USER = 9000;
const METADATA = 39000;
const ADMINS = 39001;
const MEMBERS = 39002;

/** A group's address: `relay'group`; its relay a public `wss://` one, as a link may name it (#758) */
export function parseGroup(target: string): { relay: string; group: string } | undefined {
  const at = target.lastIndexOf("'");
  if (at <= 0) return undefined;
  const host = target.slice(0, at);
  const group = target.slice(at + 1);
  if (!/^[a-z0-9_-]+$/i.test(group)) return undefined;
  const [relay] = publicRelayUrls([host.includes('://') ? host : `wss://${host}`]);
  return relay ? { relay, group } : undefined;
}

const people = (event: SignedEvent | undefined): string[] =>
  (event?.tags ?? []).flatMap((t) => (t[0] === 'p' && t[1] ? [t[1]] : []));

const value = (event: SignedEvent | undefined, name: string): string | undefined =>
  event?.tags.find((t) => t[0] === name)?.[1];

export function nip29Transport(): ChatTransport {
  const connect = async (context: TransportContext): Promise<TransportSession> => {
    const groupOf = (conversation: Conversation) => parseGroup(conversation.target);
    /** A moderation or membership event for the group, on its relay */
    const groupEvent = async (conversation: Conversation, kind: number, tags: string[][] = []) => {
      const at = groupOf(conversation);
      if (!at) return fail('Not a group address');
      const template = { kind, created_at: now(), tags: [['h', at.group], ...tags], content: '' };
      const sent = await signAndSend(template, [at.relay], context);
      return sent.success ? ok(undefined) : sent;
    };
    return {
      open: async (target) => {
        const at = parseGroup(target);
        if (!at) return fail('Not a group address');
        const found = await fetchEvents(
          { kinds: [METADATA, ADMINS, MEMBERS], '#d': [at.group] },
          [at.relay],
          { waitForAll: true }
        );
        const of = (kind: number) => newestOf(found.filter((e) => e.kind === kind));
        const metadata = of(METADATA);
        if (!metadata) return fail('Group not found on its relay');
        const title = value(metadata, 'name');
        const about = value(metadata, 'about');
        const picture = value(metadata, 'picture');
        return ok({
          id: `nip29:${target}`,
          transport: 'nip29',
          target,
          members: people(of(MEMBERS)),
          admins: people(of(ADMINS)),
          relays: [at.relay],
          ...(title ? { title } : {}),
          ...(about ? { about } : {}),
          ...(picture ? { picture } : {}),
        });
      },
      create: async () => fail('Groups are created on their relay'),
      /** Adding someone, as an admin; adding oneself is a request to join */
      invite: (conversation, pubkey) =>
        pubkey === context.pubkey
          ? groupEvent(conversation, JOIN)
          : groupEvent(conversation, PUT_USER, [['p', pubkey]]),
      leave: (conversation) => groupEvent(conversation, LEAVE),
      send: async (conversation, rumor) => {
        const at = groupOf(conversation);
        if (!at) return fail('Not a group address');
        const sent = await signAndSend(rumor, [at.relay], context);
        return sent.success ? ok(undefined) : sent;
      },
      watch: (conversation) => {
        const at = groupOf(conversation);
        const kinds = [NIP29_TEXT_KIND, REACTION_KIND, DELETION_KIND];
        return at
          ? watchMessages(conversation, [{ kinds, '#h': [at.group], limit: 300 }], context)
          : () => {};
      },
      files: publicFiles,
      stop: () => {},
    };
  };
  return {
    id: 'nip29',
    level: 'public',
    capabilities: {
      create: [],
      invite: true,
      files: true,
      reactions: true,
      disappearing: 'message',
    },
    textKind: NIP29_TEXT_KIND,
    tagsFor: (conversation) => [['h', parseGroup(conversation.target)?.group ?? '']],
    connect,
  };
}
