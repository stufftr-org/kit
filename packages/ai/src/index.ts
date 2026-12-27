/**
 * @stufftr/ai - AI fill: a post's form filled from text (and an image) by an AI (#598, ADR-0020)
 *
 * The main entry is framework-free: the provider interface, the providers registered on this page
 * (`registerAiProvider`; `@stufftr/ai/claude` and `@stufftr/ai/gemini` register themselves when
 * imported) and the fill logic: the prompt for a manifest (`fillPrompt`, its form as JSON Schema
 * from the field plugins), and reading the answer back as form data (`readFill`). The user's own
 * key is sent to the provider they pick, from their browser; the result is only ever a draft the
 * user checks in the composer. `/web` is the dialog, registered as the `ai-fill` action at
 * `composer-menu`; a manifest leaves fields out with the action's input `exclude`.
 */

import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';
import { createRegistry } from '@stufftr/core/helpers/registry';
import type { Result } from '@stufftr/core/helpers/result';
import { declaredUses } from '@stufftr/manifest/manifestActions';
import { findJsonObject } from '@stufftr/manifest/formJson';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { checkSuggestedLinks, keepKnownLinks, type SuggestedLink } from '@stufftr/plugin-links';
import { formJsonSchema, type ParsedFormJson, parseFormJson } from '@stufftr/plugins/formJson';

/** The dialog's text, for apps with their own UI too (its "How do I get a key?") */
export { type AiFillMessages, DEFAULT_AI_FILL_MESSAGES } from './aiFillMessages';
export type { SuggestedLink };

/** An image sent with the text (a poster), as base64 without its data-URL prefix */
export interface AiImage {
  type: 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp';
  data: string;
}

/** What a provider is asked: a prompt, the answer's schema, the user's key */
export interface AiRequest {
  apiKey: string;
  prompt: string;
  /** The answer is JSON valid against it (each provider in its structured-output format) */
  schema: JsonSchema;
  image?: AiImage;
  /** Progress to show, e.g. a busy model's fallback */
  onStatus?: (text: string) => void;
}

/** An AI the app can call with the user's own key */
export interface AiProvider {
  id: string;
  /** Its name in the UI ("Claude") */
  name: string;
  /** What its key is called, and where to get one */
  keyLabel: string;
  keyUrl: string;
  /** A note shown next to the key, e.g. about a free tier */
  note?: string;
  /** How to get a key, step by step, shown in the dialog's "How do I get a key?" */
  keySteps?: readonly string[];
  /** The answer's text (JSON) */
  ask: (request: AiRequest) => Promise<string>;
}

// Module state: the providers registered on this page
const providers = createRegistry<AiProvider>();

/** Registers a provider (a later one with the same id replaces it); returns its unregister */
export const registerAiProvider = (provider: AiProvider): (() => void) =>
  providers.register(provider);

/** The providers registered, in order */
export const aiProviders = (): readonly AiProvider[] => providers.list();

/** The provider with `id`, else the first registered */
export const aiProvider = (id?: string | null): AiProvider | undefined =>
  (id ? providers.get(id) : undefined) ?? providers.list()[0];

/** The registered action of AI fill (`/web` registers it at `composer-menu`) */
export const AI_FILL_ACTION = 'ai-fill';

/** The action's input: fields it never fills */
export const AI_FILL_INPUT: JsonSchema = {
  type: 'object',
  properties: { exclude: { type: 'array', items: { type: 'string' } } },
  additionalProperties: false,
};

/** The fields a manifest's `ai-fill` declarations leave out (`input.exclude`), plus `extra` */
export function excludedFields(
  manifest: NostrPostManifest,
  extra: readonly string[] = []
): string[] {
  const declared = declaredUses(manifest, AI_FILL_ACTION).flatMap((a) =>
    Array.isArray(a.input?.exclude) ? (a.input.exclude as unknown[]).map(String) : []
  );
  return [...new Set([...declared, ...extra])];
}

/** The manifest without the fields AI fill leaves out */
export const fillManifest = (
  manifest: NostrPostManifest,
  exclude: readonly string[] = []
): NostrPostManifest => {
  const out = new Set(excludedFields(manifest, exclude));
  return out.size
    ? { ...manifest, fields: manifest.fields.filter((f) => !out.has(f.id)) }
    : manifest;
};

/** The JSON Schema the answer follows: the form, without the fields left out */
export const fillSchema = (manifest: NostrPostManifest, exclude?: readonly string[]): JsonSchema =>
  formJsonSchema(fillManifest(manifest, exclude));

export interface FillPromptOptions {
  exclude?: readonly string[];
  /** Today, for dates without a year (default: now) */
  today?: string;
  /** More instructions for this kind of post */
  instructions?: string;
}

/** The prompt for `text` (an image is sent beside it) */
export function fillPrompt(
  manifest: NostrPostManifest,
  text: string,
  { exclude, today = new Date().toISOString().slice(0, 10), instructions }: FillPromptOptions = {}
): string {
  const kind = manifest.metadata?.name ?? manifest.id;
  return `Fill in a "${kind}" form from this text. Today is ${today}: a date without a year is the
next one. Use only what the text says; null when it doesn't say. Only where a field's description
allows it, use what you know for certain about what the text names.${instructions ? `\n${instructions}` : ''}
Answer with JSON only, no other text, valid against this JSON Schema:
${JSON.stringify(fillSchema(manifest, exclude))}

Text:
${text || '(see the image)'}`;
}

/** How an answer is read: what it was asked with, and the links the user confirmed */
export interface ReadFillOptions {
  exclude?: readonly string[];
  /** The text the AI was given: a link it doesn't have isn't filled in unless `confirmed` */
  text?: string;
  /** An image was sent too: links that can't be checked may come from it, and are kept */
  hasImage?: boolean;
  /** Links the user confirmed (of `suggestedFillLinks`) */
  confirmed?: string[];
}

/**
 * The form data from an answer (JSON, possibly in prose), each field's `resolve` action applied.
 * An AI makes links up: with the `text` it was given, only links that has, or the user confirmed
 */
export async function readFill(
  manifest: NostrPostManifest,
  answer: string,
  { exclude, text, hasImage, confirmed }: ReadFillOptions = {}
): Promise<Result<ParsedFormJson>> {
  const json = findJsonObject(answer);
  if (!json.success) return json;
  const value =
    text === undefined ? json.data : keepKnownLinks(json.data, text, { hasImage, confirmed }).value;
  return parseFormJson(fillManifest(manifest, exclude), value);
}

const LINK = /^https?:\/\//i;

/** The links in a value, each once */
const linksIn = (value: unknown): string[] => {
  if (typeof value === 'string') return LINK.test(value.trim()) ? [value.trim()] : [];
  if (!value || typeof value !== 'object') return [];
  return [...new Set(Object.values(value).flatMap(linksIn))];
};

/**
 * The links in an answer that `text` doesn't have, for the user to confirm: checked with their
 * site where it can be asked (`checkSuggestedLinks`) by the name the form's first required text
 * field got, e.g. an artist's. Contacts those sites
 */
export async function suggestedFillLinks(
  manifest: NostrPostManifest,
  answer: string,
  { exclude, text = '', hasImage = false }: Omit<ReadFillOptions, 'confirmed'> = {}
): Promise<SuggestedLink[]> {
  const json = findJsonObject(answer);
  if (!json.success) return [];
  const { fields } = fillManifest(manifest, exclude);
  const given = (json.data ?? {}) as Record<string, unknown>;
  const named = fields.find((f) => f.required && typeof given[f.id] === 'string');
  const name = named ? String(given[named.id]) : '';
  const links = linksIn(fields.map((field) => given[field.id]));
  return checkSuggestedLinks(
    links.map((link) => ({ name, link })),
    text,
    { hasImage }
  );
}

/** Asks `provider` to fill the manifest's form from `text`: its answer, for `readFill` */
export function askFill(
  manifest: NostrPostManifest,
  request: { provider: AiProvider; apiKey: string; text: string; image?: AiImage } & Pick<
    AiRequest,
    'onStatus'
  > &
    FillPromptOptions
): Promise<string> {
  const { provider, apiKey, text, image, onStatus, ...options } = request;
  return provider.ask({
    apiKey,
    prompt: fillPrompt(manifest, text, options),
    schema: fillSchema(manifest, options.exclude),
    ...(image ? { image } : {}),
    ...(onStatus ? { onStatus } : {}),
  });
}

/** Asks (`askFill`) and reads the answer (`readFill`), without the links the text doesn't have */
export const fillWithAi = async (
  manifest: NostrPostManifest,
  request: Parameters<typeof askFill>[1]
): Promise<Result<ParsedFormJson>> =>
  readFill(manifest, await askFill(manifest, request), {
    exclude: request.exclude,
    text: request.text,
    hasImage: Boolean(request.image),
  });
