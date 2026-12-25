/**
 * A pretend transport: a community with two channels and threads, all on this page: its messages
 * go to no relay (the chat only looks up its people's profiles, as always). It shows what a
 * transport gives the chat for communities, threads, invite links, and what others decide;
 * a real one (e.g. Concord) does the same with relays.
 */

import { createChat, makeRumor, registerAction, threadReply } from '../../stufftr-chat.js';

const person = (digit) => digit.repeat(64);
export const [ME, ANN, BEN, CLEO, DAN] = ['a', 'b', 'c', 'd', 'e'].map(person);
const PICTURE = new URL('../dashboard-demo/photo.png', import.meta.url).href;
export const INVITE = 'https://town.example/invite/village#the-secret';

const now = () => Math.floor(Date.now() / 1000);
const channel = (community, title, name) => ({
  id: `town:${community}:${name}`,
  transport: 'town',
  target: name,
  title: name,
  members: [ME, ANN, BEN],
  community: { id: community, title },
});
const general = channel('town', 'Town', 'general');
const music = channel('town', 'Town', 'music');
const fair = channel('town', 'Town', 'summer fair');
const square = channel('village', 'Village', 'square');

// What the transport tells the chat, and whether the user is an admin of the town
let events;
let isAdmin = false;

/** The user gets the role or loses it: an open panel shows what they can do now */
export const setAdmin = (admin) => {
  isAdmin = admin;
  events?.onChange();
};

const inTown = ({ conversation }) => isAdmin && conversation.community?.id === 'town';

/** An element of the package's own in a panel: it gets `.context` */
class TownInvites extends HTMLElement {
  set context({ messages }) {
    if (this.firstChild) return;
    const copy = document.createElement('str-copy');
    this.append(Object.assign(copy, { label: messages.copyLink, text: INVITE }));
  }
}

/** What an admin of the town sees more in the details of the community and of a message */
export function registerAdminSections() {
  customElements.define('town-invites', TownInvites);
  registerAction({
    id: 'town-invites',
    label: 'Invite link',
    place: 'chat:community',
    tagName: 'town-invites',
    isShown: inTown,
  });
  registerAction({
    id: 'town-remove',
    label: 'Remove for everyone',
    place: 'chat:message',
    isDanger: true,
    confirm: 'Remove this message for everyone?',
    isShown: inTown,
    run: async (context) => {
      // The role may be gone since the row was drawn
      if (!inTown(context))
        return { success: false, error: new Error("You aren't an admin of the town anymore") };
      events.onHidden(context.conversation.id, 'moderator', ({ id }) => id === context.message.id);
      return { success: true, data: undefined };
    },
  });
}

function townTransport() {
  let at = now() - 3600;
  let joined = false;
  const session = ({ onMessage, onHidden, onLeft, ...context }) => {
    const known = new Map();
    const onConversation = (conversation) => {
      known.set(conversation.id, conversation);
      context.onConversation(conversation);
    };
    const add = (conversation, pubkey, { kind = 9, content, tags = [] }, time) => {
      at += 60;
      const rumor = makeRumor({ kind, content, tags, created_at: time ?? at }, pubkey);
      onMessage({ ...rumor, conversation: conversation.id });
      return rumor;
    };
    onConversation(general);
    onConversation(music);
    onConversation(fair);
    add(general, ANN, { content: 'Welcome to the town!' });
    const lunch = add(general, ME, { content: 'Lunch at the market today?' });
    const yes = add(general, BEN, threadReply(lunch, { content: 'Yes! At noon?' }));
    add(general, ANN, threadReply(lunch, { content: 'Half past, I have a meeting' }, yes));
    add(general, BEN, {
      kind: 7,
      content: '👍',
      tags: [
        ['e', lunch.id],
        ['p', ME],
        ['k', '9'],
      ],
    });
    // On the device, but someone else took them away: collapsed, until "Show"
    const advert = add(general, CLEO, {
      content: 'Cheap umbrellas!',
      tags: [['imeta', `url ${PICTURE}`, 'm image/png']],
    });
    onHidden(general.id, 'moderator', ({ id }) => id === advert.id);
    add(general, DAN, { content: 'You are all wrong about lunch' });
    onHidden(general.id, 'banned', ({ pubkey }) => pubkey === DAN);
    const lost = add(general, ANN, { content: 'Has anyone seen a green umbrella?' });
    add(general, BEN, threadReply(lost, { content: 'There is one at the library' }));
    add(music, BEN, { content: 'Rehearsal on Friday, bring your instruments' });
    // A moderator deleted this channel: what is on the device stays, until the user deletes it
    add(fair, ANN, { content: 'Thank you all for coming!' });
    onConversation({ ...fair, closed: 'deleted' });
    return {
      // Founds a community, and returns its first channel
      create: async ({ title }) => {
        const first = channel(`founded-${now()}`, title, 'general');
        onConversation(first);
        return { success: true, data: first };
      },
      leave: async ({ community }) => {
        for (const c of known.values()) if (c.community.id === community.id) onLeft(c.id);
        return { success: true, data: undefined };
      },
      // What an invite link leads to, before joining
      preview: async () => ({
        success: true,
        data: {
          title: 'Village',
          about: 'The next one along the road',
          ...(joined ? { joined: square.id } : {}),
        },
      }),
      // Only called once the user clicked Join
      open: async () => {
        joined = true;
        onConversation(square);
        add(square, ANN, { content: 'Hello, new neighbour!' });
        return { success: true, data: square };
      },
      send: async (conversation, rumor) => {
        // Someone answers, so there is something to read
        if (rumor.kind === 9) {
          setTimeout(() => add(conversation, ANN, { content: 'Good to know' }, now()), 2000);
        }
        return { success: true, data: undefined };
      },
      files: {
        attachments: ({ tags }) =>
          tags.some(([name]) => name === 'imeta') ? [{ url: PICTURE, type: 'image/png' }] : [],
        open: async (_conversation, _message, data) => data,
      },
      stop: () => {},
    };
  };
  /** A moderator removes the user from the town, or lets them back in */
  const setRemoved = (removed) => {
    for (const c of [general, music]) {
      events.onConversation({ ...c, closed: removed ? 'removed' : undefined });
    }
  };
  const transport = {
    id: 'town',
    level: 'basic',
    capabilities: {
      create: ['community'],
      invite: false,
      files: false,
      reactions: true,
      threads: true,
    },
    textKind: 9,
    tagsFor: () => [],
    opens: (target) => target.startsWith('https://town.example/invite/'),
    connect: async (context) => {
      events = context;
      return session(context);
    },
  };
  return { transport, setRemoved };
}

export async function townChat() {
  const { transport, setRemoved } = townTransport();
  const chat = await createChat({
    signer: { getPublicKey: async () => ME },
    transports: [transport],
  });
  // Pretend people have no profiles
  await chat.setNickname(ANN, 'Ann');
  await chat.setNickname(BEN, 'Ben');
  await chat.setNickname(CLEO, 'Cleo');
  await chat.setNickname(DAN, 'Dan');
  return { chat, setRemoved };
}
