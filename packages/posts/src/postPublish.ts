/**
 * @stufftr/posts - Publishing a post of a manifest's body (`StrPost`, #695): its values in its
 * scope, reading them from its events (view, edit), the standards warnings of what it would
 * publish, and publishing it. No UI and no json-render: a bot, a CLI or `@stufftr/ai` publishes
 * an envelope's post with this alone; `@stufftr/web`'s `<str-post>` builds on it.
 *
 * Publishing runs what the composer runs: the values checked (schemas, `required`, the rules, the
 * plugins'), mapped with `mapTo` and `attachTo` into events (`validateAndCoordinate`), checked
 * against the post's `output` and the kinds allowlist, then the manifest's actions before and
 * after, and the signer.
 */

import { NOBODY_PUBKEY } from '@stufftr/core/nostr/event';
import { isShownInNote, tokenizeNoteContent } from '@stufftr/core/nostr/noteContent';
import type { ActionOutput } from '@stufftr/manifest/actionTypes';
import { eventFits } from '@stufftr/manifest/manifestActions';
import { getFieldsByKind } from '@stufftr/manifest/manifestMappings';
import { type EventStandardsIssue, eventStandardsIssues } from '@stufftr/manifest/standardsCheck';
import type { EventBundle, NostrPostManifest } from '@stufftr/manifest/types';
import { checkByKind, similarByKind } from '@stufftr/plugins/kindPublishers';
import type { SignedEvent } from '@stufftr/signer';
import { templateDTag, withTemplateTitle } from './postTemplates';
import { publishWithHooks, signedInPubkey, validateAndCoordinate } from './publish';
import { DEFAULT_PUBLISH_MESSAGES, type PublishMessages } from './publishMessages';
import type { ReplyTarget } from './replies';
import { extractPrefillFromEvent } from './updates';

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

type ReadEvent = Parameters<typeof extractPrefillFromEvent>[0];

/**
 * An event as its card shows it: without the tag values its text already shows (a photo or link
 * written in it, a hashtag), so they aren't drawn twice (#691, round 7). Only when the post type
 * shows the event's `content` as text (a field mapped to it without a JSON `path`): a JSON
 * content that happens to hold a URL keeps its tags
 */
export function withoutShownTags<E extends ReadEvent>(post: NostrPostManifest, event: E): E {
  const fields = getFieldsByKind(post, event.kind, [event.kind]);
  const asText = fields.some((field) =>
    field.mapTo.some((t) => t.kind === event.kind && t.target === 'content' && !t.path)
  );
  if (!asText) return event;
  const tagNames = new Set(
    fields.flatMap((field) =>
      field.mapTo.flatMap((t) => (t.kind === event.kind && t.target === 'tag' ? [t.tagName] : []))
    )
  );
  const tokens = tokenizeNoteContent(event.content, event.tags);
  const tags = event.tags.filter(
    ([name, value]) => !(name && value && tagNames.has(name) && isShownInNote(tokens, value))
  );
  return tags.length === event.tags.length ? event : { ...event, tags };
}

/** The values a post's card shows: `valuesFromEvents` of the event `withoutShownTags` */
export function viewValuesFromEvent(
  post: NostrPostManifest,
  event: ReadEvent
): Record<string, unknown> {
  return valuesFromEvents(post, [withoutShownTags(post, event)]);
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
  /**
   * The events' `title` instead of the title template's (a wiki page's name with the detail that
   * tells it apart, `<str-wiki-slug>`)
   */
  eventTitle?: string;
  /** A new version of a post that exists (edit), for the kind publishers' checks (Q23) */
  editing?: boolean;
  /**
   * Asked when a kind publisher's check couldn't tell (a relay didn't answer), with what it
   * says; resolves to whether to publish anyway. None: publish, with the messages in `warnings`
   */
  confirmUnchecked?: (messages: string[]) => Promise<boolean>;
  /**
   * Asked before a new post is published, when its kind's publisher found posts that may be the
   * same one; resolves to whether to publish anyway. None: relays aren't searched
   */
  confirmSimilar?: (messages: string[]) => Promise<boolean>;
  /** The manifest's address, for the `a` tag of the post's events */
  manifestRef?: string;
  /** The event the post replies to, and its thread's root (`buildReplyTarget`) */
  replyTo?: ReplyTarget;
  /** Tags added to every event, `tagname:value` comma separated (a preset's, #427) */
  extraTags?: string;
  /** An AI filled in parts of it: its events get the label (ADR-0029) */
  aiDraft?: boolean;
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
  | {
      events: SignedEvent[];
      afterPublishErrors: Error[];
      /** What the kind publishers' checks couldn't tell, published anyway (Q23) */
      warnings?: string[];
    }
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

/**
 * What the post's values would publish that the NIPs don't define (#698): Markdown in a plain-text
 * content, a tag the kind doesn't define, a tag of several lines, an identifier NIP-73 doesn't
 * list. Warnings only; none while the values don't pass their checks yet
 */
export function standardsWarnings(
  post: NostrPostManifest,
  values: Record<string, unknown>,
  format = ''
): EventStandardsIssue[] {
  const coordinated = validateAndCoordinate(post, values, {
    pubkey: NOBODY_PUBKEY,
    selectedFormatId: format,
  });
  if ('validationError' in coordinated) return [];
  const seen = new Set<string>();
  return coordinated.bundle.events.flatMap(eventStandardsIssues).filter((issue) => {
    const key = `${issue.code} ${issue.at}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

type Coordinated = ReturnType<typeof validateAndCoordinate>;

/** Why the values can't be built into events, as a refusal */
function refusalOf(
  error: Extract<Coordinated, { validationError: unknown }>['validationError']
): PublishRefusal {
  if (!error) return { errors: {} };
  return error.type === 'fields'
    ? { errors: error.errors, ...(error.message ? { message: error.message } : {}) }
    : { errors: {}, message: error.message };
}

/**
 * The kind publishers' checks of a post's events, before any hook (Q23 on #698): a refusal, the
 * author's no to what they couldn't tell, or what they couldn't tell
 */
/** What checking a post's built events reads of its request */
type CheckedRequest = Pick<
  PublishRequest,
  'post' | 'values' | 'output' | 'editing' | 'relays' | 'confirmUnchecked' | 'confirmSimilar'
>;

async function kindChecks(
  request: CheckedRequest,
  bundle: EventBundle,
  pubkey: string
): Promise<{ refused: PublishRefusal } | { unknown: string[] }> {
  const context = {
    post: request.post,
    values: request.values,
    pubkey,
    editing: request.editing === true,
    ...(request.relays ? { relays: request.relays } : {}),
  };
  const checked = await checkByKind(bundle.events, context);
  if (checked.refused) return { refused: { errors: {}, message: checked.refused } };
  const { unknown } = checked;
  if (unknown.length > 0 && request.confirmUnchecked && !(await request.confirmUnchecked(unknown)))
    return { refused: { errors: {}, message: unknown.join(' ') } };
  if (request.confirmSimilar && !request.editing) {
    const similar = await similarByKind(bundle.events, context);
    if (similar.length > 0 && !(await request.confirmSimilar(similar)))
      return { refused: { errors: {}, message: similar.join(' ') } };
  }
  return { unknown };
}

/**
 * The events a post's values make, as publishing builds them, now or when a post queued to sign
 * later is signed: validated and mapped, under the post's own d-tag (an edit's), else its
 * template's (Q20), with its template's title
 */
export function buildPostEvents(
  post: NostrPostManifest,
  formData: Record<string, unknown>,
  options: Parameters<typeof validateAndCoordinate>[2] & { eventTitle?: string }
): ReturnType<typeof validateAndCoordinate> {
  const { eventTitle, ...rest } = options;
  const dTag = rest.dTag || templateDTag(post, formData);
  const built = validateAndCoordinate(post, formData, { ...rest, ...(dTag ? { dTag } : {}) });
  return 'bundle' in built
    ? { ...built, bundle: withTemplateTitle(built.bundle, formData, eventTitle) }
    : built;
}

/**
 * Whether a post's built events may be published: valid, within its `output`, and passing the
 * kind publishers' checks; what couldn't be checked comes back as `unknown`
 */
export async function checkPostEvents(
  request: CheckedRequest,
  built: ReturnType<typeof validateAndCoordinate>,
  pubkey: string
): Promise<{ refused: PublishRefusal } | { unknown: string[] }> {
  if ('validationError' in built) return { refused: refusalOf(built.validationError) };
  const outside = outputRefusal(built.bundle, request.output);
  if (outside) return { refused: outside };
  return kindChecks(request, built.bundle, pubkey);
}

/** Publishes a post's values: checked, mapped, within its output, signed (see the module's notes) */
export async function publishPost(request: PublishRequest): Promise<PublishOutcome> {
  const build = (formData: Record<string, unknown>, pubkey: string) =>
    buildPostEvents(request.post, formData, {
      pubkey,
      selectedFormatId: request.format ?? '',
      ...(request.manifestRef ? { manifestRef: request.manifestRef } : {}),
      ...(request.dTag ? { dTag: request.dTag } : {}),
      ...(request.eventTitle ? { eventTitle: request.eventTitle } : {}),
      ...request.replyTo,
      ...(request.extraTags ? { extraTags: request.extraTags } : {}),
      ...(request.aiDraft ? { aiDraft: true } : {}),
      ...(request.advanced ? { advanced: true } : {}),
    });
  // The fields first: an empty required one is named before a signer is asked (#691, round 7)
  const values = build(request.values, NOBODY_PUBKEY);
  if ('validationError' in values) return { refused: refusalOf(values.validationError) };
  const pubkey = await signedInPubkey(undefined, true);
  if (!pubkey) return { refused: { errors: {}, message: 'Sign in to publish' } };
  const coordinate = (formData: Record<string, unknown>) => build(formData, pubkey);
  const checked = await checkPostEvents(request, coordinate(request.values), pubkey);
  if ('refused' in checked) return checked;
  const { unknown } = checked;
  const outcome = await publishWithHooks({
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
    ...(request.output ? { output: request.output } : {}),
  });
  // Headless: published anyway, with what couldn't be checked
  return unknown.length > 0 && !request.confirmUnchecked && 'events' in outcome
    ? { ...outcome, warnings: unknown }
    : outcome;
}
