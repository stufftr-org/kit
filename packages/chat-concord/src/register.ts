/**
 * @stufftr/chat-concord/register - Adds Concord to the page's chats (`accountChat`, the chat
 * elements), and what its admins do to the chat's Details. Its code loads with the first chat.
 */

import { addChatTransport } from '@stufftr/chat/browser';
import { addKeptData, indexedDbUsage } from '@stufftr/local/browser';
import { registerConcordSections } from './sections';

registerConcordSections();

// "On this device" lists them with their size
addKeptData({
  id: 'concord',
  label: 'Concord communities',
  usage: () => indexedDbUsage(['stufftr-concord:']),
});

addChatTransport('concord', async () => {
  const [{ concordTransport }, { browserPictures, indexedDbConcordStorage }] = await Promise.all([
    import('./transport'),
    import('./browser'),
  ]);
  return concordTransport({ storage: indexedDbConcordStorage, pictures: browserPictures });
});
