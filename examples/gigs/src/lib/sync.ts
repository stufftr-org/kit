/**
 * Drafts and settings synced between the user's devices through evolustr, from the start: once
 * signed in, the user's signer is asked to open (or, the first time anywhere, create) their synced
 * data. The user can turn it off, or any part of it, on the Outbox page, and keep the AI keys on
 * one device. Started before the outbox is first used, so its drafts go through sync. Signed gigs
 * waiting for their poster stay on the device that has the poster.
 */

import { type AiSettingNames, aiSyncPart } from '@stufftr/ai/browser';
import '@stufftr/ai/claude';
import '@stufftr/ai/gemini';
import { DEFAULT_SYNC_PARTS } from '@stufftr/local';
import { startEvolustrSync } from '@stufftr/local/evolustr';

/** The app's settings that sync, with the AI's (the others, like test mode and the theme, are this device's) */
export const SYNCED_SETTINGS: ReadonlySet<string> = new Set(['gigs:cities']);

/** What the AI's settings are called here since before `@stufftr/ai` kept them */
export const AI_SETTINGS: AiSettingNames = {
  provider: 'gigs:ai-provider',
  keys: { claude: 'gigs:api-key', gemini: 'gigs:gemini-key' },
};

const ai = aiSyncPart(AI_SETTINGS);

export const sync = startEvolustrSync({
  gateways: ['nsite.lol'],
  autoStart: true,
  parts: {
    ...DEFAULT_SYNC_PARTS,
    settings: {
      ...ai,
      label: 'Settings (AI, cities)',
      settings: (name) => SYNCED_SETTINGS.has(name) || ai.settings(name),
    },
  },
});
