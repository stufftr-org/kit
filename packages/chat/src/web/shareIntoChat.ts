/**
 * What another app shared (or the page got otherwise) into a chat the user chooses: it becomes that
 * chat's draft, text and files. Nothing is sent before they press Send. The app offers it as a
 * share action (`registerShareAction` of `@stufftr/pwa`).
 */

import { addDraftFiles } from '../browser/draftFiles';
import type { Chat } from '../chat';

export interface ShareIntoChatMessages {
  heading: string;
}

export const DEFAULT_SHARE_INTO_CHAT_MESSAGES: ShareIntoChatMessages = {
  heading: 'Share into which chat?',
};

/** Asks for the chat: its id, or undefined when the user closed it */
async function askForChat(chat: Chat, { heading }: ShareIntoChatMessages) {
  await Promise.all([import('./forwardElement'), import('@stufftr/ui/web/dialog')]);
  const dialog = document.createElement('str-dialog');
  dialog.heading = heading;
  const chats = document.createElement('str-chat-forward');
  Object.assign(chats, { chat, pick: true });
  dialog.append(chats);
  document.body.append(dialog);
  const id = await new Promise<string | undefined>((resolve) => {
    chats.addEventListener('chat-pick', (e) => resolve((e as CustomEvent<string>).detail));
    dialog.addEventListener('close', () => resolve(undefined));
    dialog.showModal();
  });
  dialog.remove();
  return id;
}

/**
 * Adds it to the draft of the chat `into`, else of the one the user is asked for; resolves to its
 * id (open it then), or undefined when the user closed the question
 */
export async function shareIntoChat(
  chat: Chat,
  shared: { text?: string; files?: readonly File[] },
  messages: ShareIntoChatMessages = DEFAULT_SHARE_INTO_CHAT_MESSAGES,
  into?: string
): Promise<string | undefined> {
  const id = into ?? (await askForChat(chat, messages));
  if (id === undefined) return undefined;
  const { draft } = await chat.settings(id);
  const text = [draft, shared.text].filter(Boolean).join('\n');
  if (shared.text) await chat.configure(id, { draft: text });
  if (shared.files?.length) await addDraftFiles(chat, id, shared.files);
  return id;
}
