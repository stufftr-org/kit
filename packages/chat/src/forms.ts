/**
 * Forms in a chat (#1008): a question that names a manifest by its address, and an answer that
 * carries what was filled in. Both are messages with a text, so other apps show the question and
 * "Are you coming?: Yes". Only the manifest's fields count here, not where they'd go in an event
 * (`mapTo`): a form for a chat may leave that out. Nothing is published.
 */

import { isEmptyValue } from '@stufftr/core/helpers/values';
import { altValue } from '@stufftr/manifest/altValue';
import { validateFormData } from '@stufftr/manifest/coordinator';
import { flatFields } from '@stufftr/manifest/groupFields';
import type { NostrPostManifest, PostField } from '@stufftr/manifest/types';
import { fieldDefault } from '@stufftr/manifest/valueSchema';
import { publishedFormData } from '@stufftr/manifest/visibility';
import { getField } from '@stufftr/plugins/fields';
import { validateWithPlugins } from '@stufftr/posts';
import { textMessage, typedContent, typedMessage } from './messages';
import type { MessageDraft, Rumor } from './types';

const ASK = 'stufftr/ask';
export const FORM_ANSWER = 'stufftr/answer';

export type FormValues = Record<string, unknown>;

/** A question answered by a form: the manifest at `address` (`30078:…`) */
export const formQuestion = (text: string, address: string): MessageDraft =>
  typedMessage({ type: ASK, data: null, manifest: address }, text.trim());

/** The address of the form a message asks to fill in */
export function askedForm(message: Pick<Rumor, 'tags'>): string | undefined {
  const content = typedContent(message);
  return content?.type === ASK ? content.manifest : undefined;
}

/** The manifest as a chat's form: every field, wherever a post would write it */
export const formOf = ({
  publishFormats: _,
  ...manifest
}: NostrPostManifest): NostrPostManifest => ({
  ...manifest,
  fields: manifest.fields.map((field) => ({ ...field, mapTo: [] })),
});

/**
 * Whether a form asks for a file. Those can't be answered yet: a field uploads its file as a
 * public one, and a chat's files are encrypted.
 */
export const asksForFiles = ({ fields }: Pick<NostrPostManifest, 'fields'>): boolean =>
  flatFields(fields).some((field) => field.uiPlugin === 'media');

/** What a form starts with: its fields' defaults */
export const startValues = ({ fields }: Pick<NostrPostManifest, 'fields'>): FormValues =>
  Object.fromEntries(
    fields.flatMap((field) => {
      const value = fieldDefault(field);
      return value === undefined ? [] : [[field.id, value]];
    })
  );

/** What was filled in, without empty fields and those a rule hides */
export const filledIn = (form: NostrPostManifest, values: FormValues): FormValues =>
  Object.fromEntries(
    Object.entries(publishedFormData(form, values)).filter(([, value]) => !isEmptyValue(value))
  );

/** What is wrong with the values: the form's rules and its plugins' checks, in words */
export function formProblems(form: NostrPostManifest, values: FormValues): string[] {
  const filled = filledIn(form, values);
  const checked = validateFormData(form, filled);
  return checked.success
    ? Object.values(validateWithPlugins(form, filled))
    : checked.error.map(({ message }) => message);
}

const valueText = (field: PostField, value: unknown, words: { yes: string; no: string }) => {
  if (typeof value === 'boolean') return value ? words.yes : words.no;
  const own = getField(field.uiPlugin)?.formatValue?.(value, field);
  if (own) return own;
  return typeof value === 'string' && !field.input?.options ? value : altValue(field, value);
};

/**
 * The answer as a text: after the question (or an app's name for its form), or a line per field
 * when there are several
 */
export function answerText(
  question: string,
  form: Pick<NostrPostManifest, 'fields'>,
  values: FormValues,
  words: { yes: string; no: string }
): string {
  const lines = form.fields.flatMap((field) => {
    const value = values[field.id];
    const text = isEmptyValue(value) ? '' : valueText(field, value, words);
    return text ? [{ label: field.metadata?.label ?? field.id, text }] : [];
  });
  const [only, ...more] = lines;
  if (!only) return question;
  return form.fields.length === 1 && more.length === 0
    ? `${question}: ${only.text}`
    : [question, ...lines.map(({ label, text }) => `${label}: ${text}`)].join('\n');
}

/** The answer to a question, or to an app's own form: the values, the form that shows them, their text */
export function formAnswer(
  to: Pick<Rumor, 'id' | 'pubkey'> | undefined,
  address: string,
  values: FormValues,
  text: string
): MessageDraft {
  const typed = typedMessage({ type: FORM_ANSWER, data: values, manifest: address }, text);
  return textMessage(text, { ...(to ? { replyTo: to } : {}), tags: typed.tags });
}
