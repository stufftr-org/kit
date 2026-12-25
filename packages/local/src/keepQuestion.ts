/**
 * @stufftr/local - The question the user is asked before a value is kept outside this device, and
 * the prompt a UI registers to ask it (`setKeepPrompt`; `keepConsent` asks)
 */

import type { KeepReach } from './keep';
import type { SharedSetting } from './sharedSettings';

/** One value the user is asked about: where it would go and who can read it there */
export interface KeepValueQuestion {
  /** What is kept (the key it's kept under) */
  key: string;
  target: string;
  reach: KeepReach;
  /** Whom it shares with: a community's group (its keeper's `group`) */
  group?: string;
  /** What it is, for the user (e.g. "Your theme", "Genre") */
  label?: string;
  /** The shared settings it writes and what each holds ("Use for all apps" to `Keeper.shared`) */
  settings?: SharedSetting[];
}

/**
 * Asked once per page, at the first change that would leave this device (#713, 2026-12-22): every
 * value the page keeps outside it that the user wasn't asked about yet, each answered on its own
 */
export interface KeepConsentQuestion {
  kind: 'consent';
  /** Whose values: the page's name */
  label?: string;
  values: KeepValueQuestion[];
}

/** Asked when values kept on this device could now move to `target` (sync became active) */
export interface KeepMoveQuestion {
  kind: 'move';
  target: string;
  reach: KeepReach;
  /** How many values would move */
  count: number;
}

export type KeepQuestion = KeepConsentQuestion | KeepMoveQuestion;

/** `target`: keep it there (or move it); `device`: keep it on this device only */
export type KeepAnswer = 'target' | 'device';

/** An answer for every value asked (by key), or one for all; a value left out: this device */
export type KeepReply = KeepAnswer | Readonly<Record<string, KeepAnswer>>;

/** The answer for `key` in `reply` */
export const answerFor = (reply: KeepReply, key: string): KeepAnswer =>
  typeof reply === 'string' ? reply : (reply[key] ?? 'device');

/** Asks the user; undefined: no answer (closed), kept on this device and asked again later */
export type KeepPrompt = (question: KeepQuestion) => Promise<KeepReply | undefined>;

let prompt: KeepPrompt | undefined;

/** Registers the UI that asks the user; returns the function that takes it out again */
export function setKeepPrompt(next: KeepPrompt): () => void {
  prompt = next;
  return () => {
    if (prompt === next) prompt = undefined;
  };
}

/** Whether a UI to ask the user is registered */
export const hasKeepPrompt = (): boolean => prompt !== undefined;

/** Asks the user through the registered prompt; undefined without one or without an answer */
export async function askKeep(question: KeepQuestion): Promise<KeepReply | undefined> {
  if (!prompt) return undefined;
  try {
    return await prompt(question);
  } catch {
    return undefined;
  }
}
