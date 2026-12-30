/**
 * The chat as an ES module: with Concord's communities, whose code loads with the first chat. The
 * classic script (chat.ts alone) leaves them out, as it is one file.
 */

export { setInviteBase } from '@stufftr/chat-concord/register';
export * from './chat';
