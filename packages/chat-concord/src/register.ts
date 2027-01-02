/**
 * @stufftr/chat-concord/register - Adds Concord to the page's chats (`accountChat`, the chat
 * elements), and what its admins do to the chat's Details. Its code loads with the first chat.
 */

import { addChatTransport } from '@stufftr/chat/browser';
import { addKeptData, indexedDbUsage } from '@stufftr/local/browser';
import { registerConcordSections } from './sections';

registerConcordSections();

let inviteBase: string | undefined;

/**
 * The app's address, if it opens `<address>/invite/…` itself: invite links made from then on lead
 * there (`ConcordOptions.inviteBase`). Before the first chat
 */
export function setInviteBase(address: string): void {
  inviteBase = address;
}

// "On this device" lists them with their size
addKeptData({
  id: 'concord',
  label: 'Concord communities',
  usage: () => indexedDbUsage(['stufftr-concord:', 'stufftr-concord-history:']),
});

addChatTransport('concord', async () => {
  const [{ concordTransport }, browser] = await Promise.all([
    import('./transport'),
    import('./browser'),
  ]);
  return concordTransport({
    storage: browser.indexedDbConcordStorage,
    history: browser.indexedDbConcordHistory,
    pictures: browser.browserPictures,
    ...(inviteBase ? { inviteBase } : {}),
  });
});
