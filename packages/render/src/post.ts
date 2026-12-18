/**
 * @stufftr/render - Posts (#695): a `StrPost`'s values in its scope, reading them from its events
 * (view, edit), the `rule` check, and publishing them. No UI: `<str-render>` and `<str-post-form>`
 * (`/web`) build on it.
 *
 * Publishing is the `publish` action. It runs what the composer runs: the values checked
 * (schemas, `required`, the rules, the plugins'), mapped with `mapTo` and `attachTo` into events
 * (`validateAndCoordinate` of `@stufftr/posts`), checked against the post's `output` and the kinds
 * allowlist, then the manifest's actions before and after, and the signer.
 */

import type { ValidationFunction } from '@json-render/core';
import type { ActionOutput } from '@stufftr/manifest/actionTypes';
import { eventFits } from '@stufftr/manifest/manifestActions';
import { evaluateRule, truthy } from '@stufftr/manifest/rules';
import type { EventBundle, NostrPostManifest } from '@stufftr/manifest/types';
import {
  DEFAULT_PUBLISH_MESSAGES,
  extractPrefillFromEvent,
  type PublishMessages,
  publishWithHooks,
  signedInPubkey,
  validateAndCoordinate,
} from '@stufftr/posts';
import type { SignedEvent } from '@stufftr/signer';

/** A post's values in its scope (`/post`), without the unset ones (`null`) */
export function postValues(state: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const post = state.post;
  if (post === null || typeof post !== 'object') return {};
  return Object.fromEntries(
    Object.entries(post).filter(([, value]) => value !== null && value !== undefined)
  );
}

/** The values of a post's events (the post and those linked to it) by field id, for `/post` */
export function valuesFromEvents(
  post: NostrPostManifest,
  events: readonly Parameters<typeof extractPrefillFromEvent>[0][]
): Record<string, unknown> {
  const values = Object.assign({}, ...events.map((event) => extractPrefillFromEvent(event, post)));
  return Object.fromEntries(post.fields.map((field) => [field.id, values[field.id] ?? null]));
}

const isEmpty = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  value === '' ||
  (Array.isArray(value) && value.length === 0);

/**
 * The `rule` check of a post's fields (`{ "type": "rule", "args": { "name": "…" } }`): the post's
 * rule of that name holds for its values (`args.values`, which the renderer gives as `/post`). A
 * field without a value passes, as rules are only checked at fields that have one
 */
export function ruleCheck(
  post: Pick<NostrPostManifest, 'rules' | 'constants'>
): ValidationFunction {
  const rules = new Map((post.rules ?? []).map((rule) => [rule.id, rule]));
  return (value, args) => {
    const rule = rules.get(String(args?.name));
    if (!rule || isEmpty(value)) return true;
    const values = (args?.values ?? {}) as Record<string, unknown>;
    const result = evaluateRule(rule.check, { ...values, constants: post.constants ?? {} });
    return result.success && truthy(result.data);
  };
}

/** What publishing a post needs */
export interface PublishRequest {
  /** The post as headless code reads it (`loadEnvelope`'s `post`) */
  post: NostrPostManifest;
  /** Its values by field id (`postValues`) */
  values: Record<string, unknown>;
  /** What publishing may produce, narrowed by the post element's `output` */
  output?: ActionOutput;
  /** The `publishFormats` entry to publish (default: the first, or the fields' kinds) */
  format?: string;
  /** The post's own address to publish a new version of (edit); its `d` tag is kept */
  dTag?: string;
  /** The manifest's address, for the `a` tag of the post's events */
  manifestRef?: string;
  relays?: string[];
  /** The author's choices for actions that sign events, by step id */
  choices?: Record<string, boolean>;
  advanced?: boolean;
  messages?: PublishMessages;
  /** Called with each step that starts (hooks, publishing, after publishing) */
  onStep?: (step: string) => void;
  isSigning?: () => boolean;
}

/** Field errors by id (and one for the whole post), when the values can't be published */
export interface PublishRefusal {
  errors: Record<string, string>;
  message?: string;
}

export type PublishOutcome =
  | { events: SignedEvent[]; afterPublishErrors: Error[] }
  | { refused: PublishRefusal };

/** Each event of the bundle against the post's `output`; the first mismatch as a refusal */
export function outputRefusal(
  bundle: EventBundle,
  output: ActionOutput | undefined
): PublishRefusal | undefined {
  if (!output) return undefined;
  for (const event of bundle.events) {
    const fits = eventFits(event, output);
    if (!fits.success) {
      return {
        errors: {},
        message: `Kind ${event.kind} isn't in the post's output (${JSON.stringify(fits.error)})`,
      };
    }
  }
  return undefined;
}

/** Publishes a post's values: checked, mapped, within its output, signed (see the module's notes) */
export async function publishPost(request: PublishRequest): Promise<PublishOutcome> {
  const pubkey = await signedInPubkey(undefined, true);
  if (!pubkey) return { refused: { errors: {}, message: 'Sign in to publish' } };
  const coordinate = (formData: Record<string, unknown>) =>
    validateAndCoordinate(request.post, formData, {
      pubkey,
      selectedFormatId: request.format ?? '',
      ...(request.manifestRef ? { manifestRef: request.manifestRef } : {}),
      ...(request.dTag ? { dTag: request.dTag } : {}),
      ...(request.advanced ? { advanced: true } : {}),
    });
  const first = coordinate(request.values);
  if ('validationError' in first) {
    const error = first.validationError;
    if (!error) return { refused: { errors: {} } };
    return error.type === 'fields'
      ? { refused: { errors: error.errors, ...(error.message ? { message: error.message } : {}) } }
      : { refused: { errors: {}, message: error.message } };
  }
  const outside = outputRefusal(first.bundle, request.output);
  if (outside) return { refused: outside };
  return publishWithHooks({
    manifest: request.post,
    formData: request.values,
    pubkey,
    relays: request.relays,
    coordinate,
    messages: request.messages ?? DEFAULT_PUBLISH_MESSAGES,
    onStep: request.onStep ?? (() => undefined),
    isSigning: request.isSigning ?? (() => false),
    ...(request.choices ? { choices: request.choices } : {}),
    ...(request.advanced ? { advanced: true } : {}),
  });
}
