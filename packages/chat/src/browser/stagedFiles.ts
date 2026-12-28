/**
 * Photos and files waiting to be sent with a chat's next message, by the chat (and thread) they are
 * for: they stay while the user looks elsewhere in the app, and never go along to another chat.
 * Module state, for this page: a reload forgets them (the text is the chat's draft, kept).
 */

import type { MediaPluginConfig } from '@stufftr/plugin-media';
import { type KeptFiles, keepFiles, releaseDeferred } from '@stufftr/plugin-media/browser';

const staged = new Map<string, readonly string[]>();
const listeners = new Set<(place: string) => void>();
const NONE: readonly string[] = [];

/** Where files wait: the account, its chat and the open thread */
export const filePlace = (pubkey: string, conversation: string, thread = ''): string =>
  `${pubkey} ${conversation} ${thread}`;

/** The local URLs of the files waiting in `place` (`deferredFile(url)` gives each back) */
export const filesIn = (place: string): readonly string[] => staged.get(place) ?? NONE;

/** The files waiting in `place` are these; the others are forgotten */
export function stageFiles(place: string, urls: readonly string[]): void {
  for (const url of filesIn(place)) if (!urls.includes(url)) releaseDeferred(url);
  if (urls.length > 0) staged.set(place, urls);
  else staged.delete(place);
  for (const listener of listeners) listener(place);
}

/** Calls `listener` with the place whose waiting files changed; returns the stop */
export function onStagedFiles(listener: (place: string) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Adds files to those waiting in `place`, shrunk to the user's quality */
export async function addStagedFiles(
  place: string,
  files: readonly File[],
  config?: MediaPluginConfig,
  max?: number
): Promise<KeptFiles> {
  const kept = await keepFiles(files, config, filesIn(place).length, max);
  stageFiles(place, [...filesIn(place), ...kept.urls]);
  return kept;
}

/**
 * Puts files into a chat's input, to be sent with its next message: for what another app shared.
 * Nothing is sent by it
 */
export const addFilesToChat = (
  pubkey: string,
  conversation: string,
  files: readonly File[]
): Promise<KeptFiles> => addStagedFiles(filePlace(pubkey, conversation), files);
