/**
 * The AIs the app calls directly with the user's own API key, from the browser (the key stays in
 * this browser): `@stufftr/ai`'s Claude and Gemini providers, each SDK loaded only when someone
 * asks it. They all get `gigPrompt` and answer with the gig as JSON, valid against `gigSchema()`;
 * `readAnswer` reads the answer the same way as a pasted one.
 */

import type { AiRequest } from '@stufftr/ai';
import { imageOfFile, setAiKeyStore } from '@stufftr/ai/browser';
import { claudeProvider } from '@stufftr/ai/claude';
import { geminiProvider } from '@stufftr/ai/gemini';
import { gigPrompt, gigSchema, loadGigPlugins } from './ai';
import { store } from './store';

/** What every provider is asked */
interface AskOptions {
  apiKey: string;
  text: string;
  poster?: File;
  suggestLinks?: boolean;
  /** Progress to show, e.g. a busy model's fallback */
  onStatus?: (text: string) => void;
}

/** An AI the app can call */
export interface AiProvider {
  id: string;
  /** Its name in the UI ("Ask Claude") */
  name: string;
  /** What its key is called, and where to get one */
  keyLabel: string;
  keyUrl: string;
  /** Stored key's name in the store */
  storeKey: string;
  /** A note shown next to the key, e.g. about a free tier */
  note?: string;
  /** How to get a key, step by step */
  keySteps?: readonly string[];
  ask: (options: AskOptions) => Promise<string>;
}

/** Asks with the gig's prompt and schema, the poster as an image */
const asking =
  (ask: (request: AiRequest) => Promise<string>) =>
  async ({ apiKey, text, poster, suggestLinks = false, onStatus }: AskOptions): Promise<string> => {
    const [image] = await Promise.all([poster ? imageOfFile(poster) : undefined, loadGigPlugins()]);
    return ask({
      apiKey,
      prompt: gigPrompt(text, { suggestLinks }),
      schema: gigSchema(),
      ...(image ? { image } : {}),
      ...(onStatus ? { onStatus } : {}),
    });
  };

/** The AIs to choose from, the first is the default */
export const AI_PROVIDERS: AiProvider[] = [
  { ...claudeProvider, storeKey: 'gigs:api-key', ask: asking(claudeProvider.ask) },
  { ...geminiProvider, storeKey: 'gigs:gemini-key', ask: asking(geminiProvider.ask) },
];

/** The provider with `id`, or the default */
export const aiProvider = (id: string | null | undefined): AiProvider =>
  AI_PROVIDERS.find((p) => p.id === id) ?? (AI_PROVIDERS[0] as AiProvider);

const storeKeyOf = (id: string) => AI_PROVIDERS.find((p) => p.id === id)?.storeKey;

// "Fill with AI" in the other forms uses the same keys
setAiKeyStore({
  get: (id) => {
    const key = storeKeyOf(id);
    return key ? store.get(key) : undefined;
  },
  set: (id, value) => {
    const key = storeKeyOf(id);
    if (key) store.set(key, value ?? null);
  },
});
