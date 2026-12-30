/**
 * @stufftr/chat/components - The chat's components for manifests (#743), registered as stubs: their
 * elements (`/web`) load when a manifest places one.
 *
 * Which chat is open, and with whom, is the reader's own (`CHAT_CONTRACT`). A manifest names a
 * chat by its id only. By people it would start a chat without a click, and a NIP-29 group would
 * log the reader in at the relay the manifest names. `StrAskToJoin` names people: it writes to them
 * only when the reader presses its button, and again to send what it shows.
 */

import { registerComponent, strictInput } from '@stufftr/plugins/components';
import {
  manifestRelays,
  schemaObject as object,
  text,
  texts,
} from '@stufftr/plugins/contractSchemas';
import { chatEntryTarget } from './chatEntryTarget';
import { CHAT_CONTRACT } from './chatStores';

const load = () => import('./web');

/** Ids of chats that may be opened: private ones only when they are on the device already */
const OPENS = '^(marmot|concord|nip17|nip28):.+$';
/** `<transport>:<community>`, or an invite link of a chat this page has */
const COMMUNITY = '^([a-z0-9]+:[^/]+|https://.+/.+#.+)$';
const isCommunity = (value: unknown): boolean =>
  typeof value === 'string' && new RegExp(COMMUNITY).test(value);
const opens = (id: unknown): boolean => typeof id === 'string' && new RegExp(OPENS).test(id);

/** A page grows with what is in it: the chat scrolls inside instead (`StrSplit`'s `fill` gives it its pane) */
const HEIGHT = { style: 'height: var(--str-pane-height, 80dvh)' };

const mode = {
  enum: ['read', 'read-write'],
  description: '`read-write` (default), or `read`: nothing can be written',
};

registerComponent({
  id: 'str-chat',
  tagName: 'str-chat',
  load,
  // `back`: before its name, e.g. a button to the list on a phone
  slots: ['back'],
  input: strictInput(
    {
      conversation: {
        type: 'string',
        pattern: OPENS,
        stores: 'open',
        description:
          "The chat's id: `marmot:<group>`, `concord:<community>:<channel>`, `nip17:<members>` or `nip28:<channel>`. A private one shows only to its members, on a device that has it",
      },
      community: {
        type: 'string',
        pattern: COMMUNITY,
        description:
          'Instead of `conversation`: a community, `concord:<id>`, which shows to its members; or an invite link to an open one, which offers to join. With a link: Everyone who sees this page can join',
      },
      channel: {
        ...text,
        description:
          'One channel of `community`, by its id; without it, all its channels are listed',
      },
      heading: { ...text, description: "Its title, instead of the chat's own" },
      mode,
      manifestRelays: {
        ...manifestRelays,
        description: "false: an invite link's relays aren't read, nor asked about",
      },
    },
    {
      description:
        'One chat (`conversation`: a private group or a public channel), or a community (`community`)',
    }
  ),
  stores: CHAT_CONTRACT,
  // Bound, it follows what the reader opens in the chat: a thread, a person's own chat; '' when they leave
  output: object({ conversation: text }),
  events: { conversation: 'str-chat-open' },
  viewOnly: true,
  properties: ({ conversation, community, manifestRelays: on, ...input }) => ({
    ...HEIGHT,
    ...input,
    ...(isCommunity(community) && !conversation
      ? { community, inviteRelays: on === false ? 'none' : 'ask' }
      : {}),
    ...(opens(conversation) ? { thread: undefined, ...chatEntryTarget(String(conversation)) } : {}),
  }),
});

registerComponent({
  id: 'str-chat-panel',
  tagName: 'str-chat-panel',
  load,
  input: strictInput(
    {
      layout: {
        enum: ['auto', 'split', 'stacked'],
        description:
          '`auto` (default): by the width it has; `split`: the list beside the open chat; `stacked`: one at a time',
      },
      create: {
        type: 'array',
        items: { enum: ['dm', 'group', 'channel', 'community'] },
        description: 'What "New chat" offers; `[]`: no "New chat". Default: all but `channel`',
      },
      mode,
    },
    { description: "The reader's chats: the list and the open chat" }
  ),
  viewOnly: true,
  properties: ({ create, ...input }) => ({
    ...HEIGHT,
    ...input,
    ...(Array.isArray(create) ? { create: create.join(',') || 'none' } : {}),
  }),
});

registerComponent({
  id: 'str-ask-to-join',
  tagName: 'str-ask-to-join',
  load,
  input: strictInput(
    {
      admins: {
        anyOf: [text, texts],
        description: 'Who gets the request, each of them: an admin of the group, `npub1…` or hex',
      },
      group: {
        ...text,
        description:
          "The group's name for readers, never its id. A member's app finds the group by it and `admins`",
      },
      list: {
        ...text,
        description:
          "The page's public list of people, `30000:<pubkey>:<name>`: the admin it belongs to is offered to add who joined",
      },
    },
    {
      required: ['admins', 'group'],
      description:
        '"Ask to join": sends the admins a private message, after showing what is sent. They add the reader to the group in their chat. A member sees the group\'s chat there instead, and an admin without the group can start it',
    }
  ),
  viewOnly: true,
  properties: ({ admins, ...input }) => ({
    ...input,
    admins: Array.isArray(admins) ? admins.join(',') : admins,
  }),
});
