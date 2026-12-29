/**
 * Drafts and settings synced between the user's devices through evolustr, from the start: once
 * signed in, the user's signer is asked to open (or, the first time anywhere, create) their synced
 * data. On the Outbox page the user can turn it off, and choose what goes to their devices, e.g.
 * keep the AI keys on one. Started before the outbox is first used, so its drafts go through sync.
 * Signed gigs waiting for their poster stay on the device that has the poster.
 */

import type { AiSettingNames } from '@stufftr/ai/browser';
import '@stufftr/ai/claude';
import '@stufftr/ai/gemini';
import { registerStores } from '@stufftr/local';
import { startEvolustrSync } from '@stufftr/local/evolustr';

/** The app's settings that sync (the others, like test mode and the theme, are this device's) */
export const SYNCED_SETTINGS: ReadonlySet<string> = new Set(['gigs:cities']);

/** What the AI's settings are called here since before `@stufftr/ai` kept them */
export const AI_SETTINGS: AiSettingNames = {
  provider: 'gigs:ai-provider',
  keys: { claude: 'gigs:api-key', gemini: 'gigs:gemini-key' },
};

registerStores({
  id: 'gigs',
  label: 'Gigs',
  stores: {
    path: 'gigs',
    data: {
      cities: { label: 'Your cities', default: 'private', max: 'private', merge: 'newest' },
    },
  },
  setting: (name) => (SYNCED_SETTINGS.has(name) ? { path: 'gigs', data: 'cities' } : undefined),
});

export const sync = startEvolustrSync({ gateways: ['nsite.lol'] });
