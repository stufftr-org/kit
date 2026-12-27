/**
 * The AIs "Fill with AI" can ask with the user's own key, from the browser: `@stufftr/ai`'s
 * Claude and Gemini, each SDK loaded only when someone asks it. The keys and the AI picked are kept
 * in the app's own store, so they sync with its settings.
 */

import { setAiKeyStore } from '@stufftr/ai/browser';
import '@stufftr/ai/claude';
import '@stufftr/ai/gemini';
import { store } from './store';

const PROVIDER = 'gigs:ai-provider';
const KEYS: Readonly<Record<string, string>> = {
  claude: 'gigs:api-key',
  gemini: 'gigs:gemini-key',
};

setAiKeyStore({
  get: (id) => (KEYS[id] ? store.get(KEYS[id]) : undefined),
  set: (id, value) => {
    if (KEYS[id]) store.set(KEYS[id], value ?? null);
  },
  getProvider: () => store.get(PROVIDER),
  setProvider: (id) => store.set(PROVIDER, id),
});
