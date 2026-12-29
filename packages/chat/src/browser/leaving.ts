/**
 * Signing out: what happens to the account's chats in this browser. Messages that can be read once
 * (Marmot) are lost with it, so the user decides, unless they already keep them in their sync.
 */

import { closeChat, forgetChat, saveChat } from './chats';
import { canSaveChat, onceChats } from './history';

/** To the user's sync and off this browser; left in it for the next sign-in; or removed */
export type LeaveChoice = 'save' | 'keep' | 'remove';

export interface LeaveQuestion {
  pubkey: string;
  /** The user's sync can take the chats */
  canSave: boolean;
  /** It couldn't: asked again */
  isFailed: boolean;
}

/** Asks; undefined: closed without an answer, the chats stay in this browser */
export type AskLeave = (question: LeaveQuestion) => Promise<LeaveChoice | undefined>;

// Module state: who asks (`/web`'s dialog), one question at a time
let ask: AskLeave | undefined;
let asking: Promise<unknown> = Promise.resolve();

/** Registers what asks (`/web` does, with a dialog); an app with its own UI replaces it */
export function setLeavePrompt(prompt: AskLeave | undefined): void {
  ask = prompt;
}

async function leave(pubkey: string): Promise<void> {
  const canSave = canSaveChat(pubkey);
  let isFailed = false;
  if (canSave && (await onceChats(pubkey)).allSync) {
    if ((await saveChat(pubkey)).success) return;
    isFailed = true;
  }
  const choice = await ask?.({ pubkey, canSave: canSave && !isFailed, isFailed });
  if (choice === 'remove') return forgetChat(pubkey);
  if (choice === 'save' && !(await saveChat(pubkey)).success) {
    const again = await ask?.({ pubkey, canSave: false, isFailed: true });
    if (again === 'remove') return forgetChat(pubkey);
  }
  await closeChat(pubkey);
}

/**
 * After signing out: asks what happens to the account's chats and does it. They move to the user's
 * sync without a question when the user keeps all messages that can be read once there.
 */
export function leaveChat(pubkey: string): Promise<void> {
  const done = asking.then(() => leave(pubkey));
  asking = done.catch(() => undefined);
  return done;
}
