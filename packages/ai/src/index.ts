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

import { isEmptyValue } from '@stufftr/core/helpers/values';
import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';
import { createRegistry } from '@stufftr/core/helpers/registry';
import type { Result } from '@stufftr/core/helpers/result';
import { declaredUses } from '@stufftr/manifest/manifestActions';
import { findJsonObject, PUBLISH_FORMAT_KEY } from '@stufftr/manifest/formJson';
import { schemaIssueText } from '@stufftr/manifest/schemaMessages';
import { validateValue } from '@stufftr/manifest/schemaValidation';
import type { NostrPostManifest, PostField } from '@stufftr/manifest/types';
import { isListField, listValue, valueSchema } from '@stufftr/manifest/valueSchema';
import { checkSuggestedLinks, keepKnownLinks, type SuggestedLink } from '@stufftr/plugin-links';
import { checkNow } from '@stufftr/plugins/checks';
import { getField } from '@stufftr/plugins/fields';
import { formJsonSchema, type ParsedFormJson, parseFormJson } from '@stufftr/plugins/formJson';
import { AI_FILL_ACTION } from './fillAction';
import { givenFields, givenValues, labelOf } from './given';

export { AI_FILL_ACTION, AI_FILL_INPUT } from './fillAction';

/** The dialog's text, for apps with their own UI too (its "How do I get a key?") */
export { type AiFillMessages, DEFAULT_AI_FILL_MESSAGES } from './aiFillMessages';
export type { SuggestedLink };
export { givenFields, givenImage, givenValues, labelOf } from './given';
export { fromVersions, type PageVersion, rewritten, type Suggestion, thinFields } from './improve';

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

/** What the form has already */
export interface FormValues {
  /** The form's values: facts for the AI, which fills only the fields that are empty */
  values?: Readonly<Record<string, unknown>>;
  /** Fields to write better though they have a value (`thinFields`) */
  improve?: readonly string[];
}

/** The fields not to fill: those left out, and those the user filled in */
const taken = (
  manifest: NostrPostManifest,
  { exclude = [], values, improve = [] }: FormValues & { exclude?: readonly string[] }
): string[] => [
  ...exclude,
  ...Object.keys(givenValues(manifest, values)).filter((id) => !improve.includes(id)),
];

/** The empty fields the AI is asked for; none: there is nothing to fill */
export const fieldsToFill = (
  manifest: NostrPostManifest,
  options: FormValues & { exclude?: readonly string[] } = {}
): NostrPostManifest['fields'] => fillManifest(manifest, taken(manifest, options)).fields;

export interface FillPromptOptions extends FormValues {
  exclude?: readonly string[];
  /** An image is sent beside the text */
  hasImage?: boolean;
  /** Today, for dates without a year (default: now) */
  today?: string;
  /** More instructions for this kind of post */
  instructions?: string;
}

const ONLY_THE_TEXT = `Use only what the text says; null when it doesn't say. Only where a field's description
allows it, use what you know for certain about what the text names.`;
/** Without a text or an image there is nothing to read: the user asks for what the AI knows */
const WHAT_YOU_KNOW = `Use what you know for certain about what the user filled in; null when you are not
certain, or when it could be about several things of that name. Don't guess.`;

/** The prompt for `text` (an image is sent beside it) and the values the form has */
export function fillPrompt(
  manifest: NostrPostManifest,
  text: string,
  options: FillPromptOptions = {}
): string {
  const { today = new Date().toISOString().slice(0, 10), instructions, values, hasImage } = options;
  const kind = manifest.metadata?.name ?? manifest.id;
  const given = givenValues(manifest, values);
  const facts = givenFields(manifest, given).map(
    (field) => `- ${labelOf(field)}: ${JSON.stringify(given[field.id])}`
  );
  const known = facts.length
    ? `\nThe user filled in these fields already. They are right: use them to understand the rest.\n${facts.join('\n')}\n`
    : '';
  const thin = (options.improve ?? []).filter((id) => Object.hasOwn(given, id));
  const better = thin.length
    ? `\nWrite these better, keeping everything they say: ${thin.join(', ')}. Null when you know nothing to add.\n`
    : '';
  const onlyForm = !text.trim() && !hasImage && facts.length > 0;
  return `Fill in a "${kind}" form from ${onlyForm ? 'what the user filled in' : 'this text'}. Today is ${today}: a date without a year is the
next one. ${onlyForm ? WHAT_YOU_KNOW : ONLY_THE_TEXT}${instructions ? `\n${instructions}` : ''}
Answer with JSON only, no other text, valid against this JSON Schema:
${JSON.stringify(fillSchema(manifest, taken(manifest, options)))}
${known}${better}${onlyForm ? '' : `\nText:\n${text || '(see the image)'}`}`;
}

/** How an answer is read: what it was asked with, and the links the user confirmed */
export interface ReadFillOptions extends FormValues {
  exclude?: readonly string[];
  /** The text the AI was given: a link it doesn't have isn't filled in unless `confirmed` */
  text?: string;
  /** An image was sent too: links that can't be checked may come from it, and are kept */
  hasImage?: boolean;
  /** Links the user confirmed (of `suggestedFillLinks`) */
  confirmed?: string[];
}

/** The text and the links the user typed into the form: links the AI didn't make up */
const knownText = (
  manifest: NostrPostManifest,
  text: string,
  values: FormValues['values']
): string => [text, ...linksIn(givenValues(manifest, values))].join('\n');

/** An answer as form data, and what its fields couldn't take */
export interface FilledForm extends ParsedFormJson {
  /** Why a field can't hold what the answer gave, by the field's id: that isn't in `formData` */
  refused: Record<string, string>;
}

/** Faults the user mends in the form, where the value is better than none */
const MENDED_IN_FORM = ['required', 'minLength', 'maxLength', 'minItems', 'maxItems'];

/** Why the field can't hold the value, in words: by its contract, a number also by its plugin */
const refusal = (field: PostField, value: unknown): string | undefined => {
  const checked = validateValue(isListField(field) ? listValue(value) : value, valueSchema(field));
  const issue = checked.success
    ? undefined
    : checked.error.find((i) => !MENDED_IN_FORM.includes(i.keyword));
  if (issue) return schemaIssueText(issue);
  return typeof value === 'number'
    ? checkNow(getField(field.uiPlugin), value, field)?.errors[0]
    : undefined;
};

/**
 * The form data from an answer (JSON, possibly in prose), each field's `resolve` action applied.
 * An AI makes links up: with the `text` it was given, only links that has, or the user confirmed.
 * With `values`, only fields that were empty: put it over them. A value its field can't hold is in
 * `refused` instead
 */
export async function readFill(
  manifest: NostrPostManifest,
  answer: string,
  options: ReadFillOptions = {}
): Promise<Result<FilledForm>> {
  const { text, hasImage, confirmed, values } = options;
  const json = findJsonObject(answer);
  if (!json.success) return json;
  const value =
    text === undefined
      ? json.data
      : keepKnownLinks(json.data, knownText(manifest, text, values), { hasImage, confirmed }).value;
  const form = fillManifest(manifest, taken(manifest, options));
  const parsed = await parseFormJson(form, value);
  if (!parsed.success) return parsed;
  const refused: Record<string, string> = {};
  const formData = { ...parsed.data.formData };
  for (const field of form.fields.filter(({ id }) => id in formData)) {
    const reason = refusal(field, formData[field.id]);
    if (!reason) continue;
    refused[field.id] = reason;
    delete formData[field.id];
  }
  return { success: true, data: { ...parsed.data, formData, refused } };
}

const LINK = /^https?:\/\//i;

/** The links in a value, each once */
const linksIn = (value: unknown): string[] => {
  if (typeof value === 'string') return LINK.test(value.trim()) ? [value.trim()] : [];
  if (!value || typeof value !== 'object') return [];
  return [...new Set(Object.values(value).flatMap(linksIn))];
};

/** A text in an object that isn't a link: what the links beside it belong to, e.g. an artist's name */
const nameIn = (value: object): string | undefined =>
  Object.values(value).find((v): v is string => typeof v === 'string' && !LINK.test(v.trim()));

/** The links in a value with whose they are: the nearest object's name, else `name` */
const namedLinks = (value: unknown, name: string): { name: string; link: string }[] => {
  if (typeof value === 'string') return linksIn(value).map((link) => ({ name, link }));
  if (Array.isArray(value)) return value.flatMap((item) => namedLinks(item, name));
  if (!value || typeof value !== 'object') return [];
  const own = nameIn(value) ?? name;
  return Object.values(value).flatMap((item) => namedLinks(item, own));
};

/** Something the AI gave that isn't in the form, e.g. a place that wasn't found */
export interface UnusedAnswer {
  /** The field's name; for something the form has no field for, the answer's */
  label: string;
  text: string;
  /** Why its field can't hold it */
  reason?: string;
  /** The form has no such field */
  isUnknown?: boolean;
}

const textIn = (value: unknown): string[] => {
  if (typeof value === 'string')
    return value.trim() && !LINK.test(value.trim()) ? [value.trim()] : [];
  return value && typeof value === 'object' ? Object.values(value).flatMap(textIn) : [];
};

/** A value in words: its texts, else as JSON, e.g. a number */
const shown = (value: unknown): string => textIn(value).join(', ') || JSON.stringify(value);

/**
 * What the answer has that `formData` (read from it by `readFill`) hasn't: not found, refused by its
 * field (with `refused` of `readFill`: `reason`), or without a field in the form (`isUnknown`)
 */
export function unusedAnswers(
  manifest: NostrPostManifest,
  answer: string,
  formData: Readonly<Record<string, unknown>>,
  options: FormValues & {
    exclude?: readonly string[];
    refused?: Readonly<Record<string, string>>;
  } = {}
): UnusedAnswer[] {
  const json = findJsonObject(answer);
  if (!json.success) return [];
  const given = (json.data ?? {}) as Record<string, unknown>;
  const unused = fieldsToFill(manifest, options).flatMap((field): UnusedAnswer[] => {
    if (!isEmptyValue(formData[field.id])) return [];
    const label = labelOf(field);
    const reason = options.refused?.[field.id];
    if (reason) return [{ label, text: shown(given[field.id]), reason }];
    const text = textIn(given[field.id]).join(', ');
    return text ? [{ label, text }] : [];
  });
  const known = new Set([PUBLISH_FORMAT_KEY, ...manifest.fields.map((field) => field.id)]);
  const unknown = Object.entries(given)
    .filter(([name, value]) => !known.has(name) && !isEmptyValue(value))
    .map(([name, value]) => ({ label: name, text: shown(value), isUnknown: true }));
  return [...unused, ...unknown];
}

/**
 * The links in an answer that `text` doesn't have, for the user to confirm: checked with their
 * site where it can be asked (`checkSuggestedLinks`) by the name beside them (a performer's), else
 * the one the form's first required text field got. Contacts those sites
 */
export async function suggestedFillLinks(
  manifest: NostrPostManifest,
  answer: string,
  options: Omit<ReadFillOptions, 'confirmed'> = {}
): Promise<SuggestedLink[]> {
  const json = findJsonObject(answer);
  if (!json.success) return [];
  const { text = '', hasImage = false, values } = options;
  const answered = (json.data ?? {}) as Record<string, unknown>;
  const all = { ...answered, ...givenValues(manifest, values) };
  const named = manifest.fields.find((f) => f.required && typeof all[f.id] === 'string');
  const name = named ? String(all[named.id]) : '';
  const links = fieldsToFill(manifest, options).flatMap((f) => namedLinks(answered[f.id], name));
  return checkSuggestedLinks(
    links.filter(({ link }, i) => links.findIndex((l) => l.link === link) === i),
    knownText(manifest, text, values),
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
    prompt: fillPrompt(manifest, text, { ...options, hasImage: Boolean(image) }),
    schema: fillSchema(manifest, taken(manifest, options)),
    ...(image ? { image } : {}),
    ...(onStatus ? { onStatus } : {}),
  });
}

/** Asks (`askFill`) and reads the answer (`readFill`), without the links the text doesn't have */
export const fillWithAi = async (
  manifest: NostrPostManifest,
  request: Parameters<typeof askFill>[1]
): Promise<Result<FilledForm>> =>
  readFill(manifest, await askFill(manifest, request), {
    exclude: request.exclude,
    text: request.text,
    values: request.values,
    hasImage: Boolean(request.image),
  });
