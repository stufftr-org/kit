/**
 * @stufftr/posts - Publishing a post made with a manifest: validation (also by the fields'
 * plugins), building its events, the manifest's actions before and after (e.g. a venue's wiki
 * page, saving to lists), and signing and sending the bundle within its output contract
 */

import { isEmptyValue } from '@stufftr/core/helpers/values';
import { isAddressableKind } from '@stufftr/core/nostr/address';
import { AI_DRAFT_TAGS } from '@stufftr/core/nostr/aiDraft';
import { dedupeTags } from '@stufftr/core/nostr/tags';
import type { ActionOutput } from '@stufftr/manifest/actionTypes';
import { coordinateEvents } from '@stufftr/manifest/coordinator';
import { kindIssues } from '@stufftr/manifest/kindPolicy';
import { composeIssues } from '@stufftr/manifest/loader';
import { fieldLabel, validateManifest } from '@stufftr/manifest/manifest';
import { eventFits, publishOutput } from '@stufftr/manifest/manifestActions';
import { getActiveKinds, getFieldTargets } from '@stufftr/manifest/manifestMappings';
import { MANIFEST_D_TAG_PREFIX } from '@stufftr/manifest/nip78';
import type {
  EventBundle,
  FormData as NostrFormData,
  NostrPostManifest,
} from '@stufftr/manifest/types';
import { publishedFormData } from '@stufftr/manifest/visibility';
import { getAction } from '@stufftr/plugins/actions';
import { publishBlockers, waitForPublishBlockers } from '@stufftr/plugins/activity';
import { prepareFormData } from '@stufftr/plugins/attached';
import { checkNow } from '@stufftr/plugins/checks';
import { getField } from '@stufftr/plugins/fields';
import { publishByKind } from '@stufftr/plugins/kindPublishers';
import { runAfterPublish, runBeforePublish } from '@stufftr/plugins/publish';
import { requestSignIn } from '@stufftr/plugins/signIn';
import {
  getPublicKey,
  isSignerTimeout,
  publishEvent,
  type SignedEvent,
  signAndPublish,
} from '@stufftr/signer';
import { parseExtraTags } from './formData';
import type { PublishMessages } from './publishMessages';
import { getUserRelays } from './relays';
import { applyReplyTargetToBundle } from './replies';

// ---------------------------------------------------------------------------
// Addressable-event helpers
// ---------------------------------------------------------------------------

export { isAddressableKind };

export const buildGeneratedDTag = (manifestId: string): string => {
  const uuid =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${MANIFEST_D_TAG_PREFIX}${manifestId}:${uuid}`;
};

export const resolveAddressableDTag = (
  manifest: NostrPostManifest,
  selectedFormatId: string,
  existingDTag: string | undefined
): string | undefined => {
  const activeKinds = getActiveKinds(manifest, {
    selectedFormatId: selectedFormatId || undefined,
  });
  return activeKinds.some(isAddressableKind)
    ? (existingDTag ?? buildGeneratedDTag(manifest.id))
    : undefined;
};

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

export interface ManifestValidationError {
  type: 'manifest';
  message: string;
}

export interface FieldValidationErrors {
  type: 'fields';
  /** By field id */
  errors: Record<string, string>;
  /** What isn't at one field: a manifest rule across fields */
  message?: string;
}

export type ValidationResult = ManifestValidationError | FieldValidationErrors | null;

/**
 * Plugins' own checks (what their `check` answers at once) of the fields that have a value, e.g. a date's
 * end not before its start. Each field is checked as written for the selected format: its
 * `mapTo` narrowed to the active kinds. Returns errors by field id.
 */
export const validateWithPlugins = (
  manifest: NostrPostManifest,
  formData: Record<string, unknown>,
  selectedFormatId?: string
): Record<string, string> => {
  const activeKinds = getActiveKinds(manifest, { selectedFormatId: selectedFormatId || undefined });
  const errors: Record<string, string> = {};
  for (const field of manifest.fields) {
    const value = formData[field.id];
    const plugin = getField(field.uiPlugin);
    // An empty value has nothing to check: a required one is said to be required (#691, round 7)
    if (isEmptyValue(value) || !plugin?.check) continue;
    const activeTargets = getFieldTargets(field).filter((t) => activeKinds.includes(t.kind));
    const found = checkNow(
      plugin,
      value,
      activeTargets.length > 0 ? { ...field, mapTo: activeTargets } : field,
      formData
    );
    const [error] = found?.errors ?? [];
    if (error) errors[field.id] = error;
  }
  return errors;
};

export const validateAndCoordinate = (
  manifest: NostrPostManifest,
  formData: NostrFormData,
  opts: {
    pubkey: string;
    selectedFormatId: string;
    manifestRef?: string;
    dTag?: string;
    extraTags?: string;
    /** An AI filled in parts of it: its events get the label (ADR-0029) */
    aiDraft?: boolean;
    replyToEventId?: string;
    replyToPubkey?: string;
    rootEventId?: string;
    rootPubkey?: string;
    rootAddress?: string;
    /** The app's advanced mode: any kind, a custom `d` on kind 30078 (#598) */
    advanced?: boolean;
  }
):
  | { bundle: EventBundle; addressableDTag: string | undefined }
  | { validationError: ValidationResult } => {
  const manifestValidation = validateManifest(manifest);
  if (!manifestValidation.success) {
    const message = manifestValidation.error.map((e) => `${e.field}: ${e.message}`).join(', ');
    return { validationError: { type: 'manifest', message: `Invalid manifest: ${message}` } };
  }

  // A published manifest with issues that change the events is shown, not used to publish
  const blocking = composeIssues(manifest, {
    plugin: getField,
    action: getAction,
    advanced: opts.advanced === true,
  });
  if (blocking.length > 0) {
    const where = blocking.map((issue) => `${issue.code} at ${issue.path || '/'}`).join(', ');
    return { validationError: { type: 'manifest', message: `Invalid manifest: ${where}` } };
  }

  const enrichedData = publishedFormData(manifest, prepareFormData(manifest, formData));

  const pluginErrors = validateWithPlugins(manifest, enrichedData, opts.selectedFormatId);
  if (Object.keys(pluginErrors).length > 0) {
    return { validationError: { type: 'fields', errors: pluginErrors } };
  }

  const addressableDTag = resolveAddressableDTag(manifest, opts.selectedFormatId, opts.dTag);

  const result = coordinateEvents(manifest, enrichedData as NostrFormData, {
    pubkey: opts.pubkey,
    createdAt: Math.floor(Date.now() / 1000),
    selectedFormatId: opts.selectedFormatId || undefined,
    manifestRef: opts.manifestRef,
    dTag: addressableDTag,
    tagSerializer: (value, field) => {
      const plugin = field.uiPlugin ? getField(field.uiPlugin) : undefined;
      return plugin?.serializeValue?.(value, field);
    },
    extraTagsFn: (value, field) => {
      const plugin = field.uiPlugin ? getField(field.uiPlugin) : undefined;
      return plugin?.extraTags?.(value, field);
    },
  });

  if (!result.success) {
    const errors: Record<string, string> = {};
    const messages: string[] = [];
    for (const err of result.error) {
      if (err.field) errors[err.field] = err.message;
      else messages.push(err.message);
    }
    const message = messages.length > 0 ? messages.join(' · ') : undefined;
    return { validationError: { type: 'fields', errors, ...(message ? { message } : {}) } };
  }

  let bundle = applyReplyTargetToBundle(result.data, {
    replyToEventId: opts.replyToEventId,
    replyToPubkey: opts.replyToPubkey,
    rootEventId: opts.rootEventId,
    rootPubkey: opts.rootPubkey,
    rootAddress: opts.rootAddress,
  });

  const parsedExtraTags = [
    ...parseExtraTags(opts.extraTags),
    ...(opts.aiDraft ? AI_DRAFT_TAGS : []),
  ];
  if (parsedExtraTags.length > 0) {
    bundle = {
      ...bundle,
      events: bundle.events.map((event) => ({
        ...event,
        tags: [...event.tags, ...parsedExtraTags],
      })),
    };
  }

  return { bundle, addressableDTag };
};

/** Detail of the composer's `str-post-submit` event (when it doesn't publish itself) */
export interface NostrPostSubmitDetail {
  bundle: EventBundle;
  dTag?: string;
  formData: Record<string, unknown>;
  manifest: NostrPostManifest;
}

/** Tags added to every event of the bundle, skipping ones an event already has */
export const withTags = (bundle: EventBundle, tags: [string, ...string[]][]): EventBundle => {
  if (tags.length === 0) return bundle;
  // A hook's bare `["a", addr]` beside the role-marked tag of the same address is dropped (#24)
  return {
    ...bundle,
    events: bundle.events.map((event) => ({
      ...event,
      tags: dedupeTags([...event.tags, ...tags]),
    })),
  };
};

// ---------------------------------------------------------------------------
// Sign-and-publish bundle
// ---------------------------------------------------------------------------

/**
 * Who publishes: the composer's `pubkey`, else (auto-publish) the signer's. Undefined when no one
 * is signed in; the app is then asked to sign the user in (`requestSignIn`). Throws when the
 * signer didn't answer in time (`isSignerTimeout`), with what to do
 */
export const signedInPubkey = async (
  pubkey: string | undefined,
  autoPublish: boolean
): Promise<string | undefined> => {
  const signer =
    !pubkey && autoPublish
      ? await getPublicKey().catch((error: unknown) => {
          if (isSignerTimeout(error)) throw error;
          return undefined;
        })
      : undefined;
  const result = pubkey ?? signer;
  if (!result) requestSignIn('publish');
  return result;
};

type BundleEvent = EventBundle['events'][number];

/** A bundle's events in signing order: a note (kind 1) first, so the others can link to it */
export const bundleSigningOrder = (events: readonly BundleEvent[]): BundleEvent[] =>
  [...events].sort((a, b) => Number(b.kind === 1) - Number(a.kind === 1));

/**
 * An event of a bundle (e.g. the kind-30078 copy of a note) linked to the bundle's first event:
 * `["e", <id>]` without a NIP-10 marker, and never on a note, so no client shows it as a reply.
 * `StrPost`'s card finds an event's copies by it (`#e`)
 */
export const linkToPrimary = (event: BundleEvent, primaryEventId: string): BundleEvent =>
  event.kind === 1 ? event : { ...event, tags: [...event.tags, ['e', primaryEventId]] };

/**
 * Throws when an event of the bundle is outside what its manifest may publish (`publishOutput`:
 * the kinds of its formats and `mapTo`, addressable ones with a `d` tag, replies to notes as
 * comments): publishing is an action, and no event outside its output contract is signed (#598).
 * In normal mode the manifest's kinds must also be allowed (`kindPolicy`); `advanced` lifts that.
 */
export const checkPublishOutput = (
  bundle: EventBundle,
  options: { advanced?: boolean; output?: ActionOutput } = {}
): void => {
  const restricted = options.advanced ? [] : kindIssues(bundle.manifest);
  if (restricted[0]) {
    throw new Error(
      `The manifest may not publish this in normal mode (${restricted[0].code} at ${restricted[0].path}). Turn on advanced mode to allow it.`
    );
  }
  const outputs = [publishOutput(bundle.manifest), ...(options.output ? [options.output] : [])];
  for (const event of bundle.events) {
    for (const output of outputs) {
      const fits = eventFits(event, output);
      if (!fits.success) {
        const { kind, missingTags } = fits.error;
        const why = missingTags.length
          ? `without ${missingTags.join(', ')}`
          : 'a kind it may not make';
        throw new Error(`The manifest may not publish this kind ${kind} event (${why})`);
      }
    }
  }
};

export const signAndPublishBundle = async (
  bundle: EventBundle,
  relays: string[] | undefined,
  options: { advanced?: boolean; output?: ActionOutput } = {}
): Promise<SignedEvent[]> => {
  checkPublishOutput(bundle, options);
  // A format without kinds: nothing to sign, no relays to look up
  if (bundle.events.length === 0) return [];
  const resolvedRelays = relays ?? (await getUserRelays());
  const signedEvents: SignedEvent[] = [];
  let primaryEventId: string | undefined;

  for (const event of bundleSigningOrder(bundle.events)) {
    const unsignedEvent = primaryEventId ? linkToPrimary(event, primaryEventId) : event;
    const { signedEvent, publishResults } = await signAndPublish(unsignedEvent, resolvedRelays);
    signedEvents.push(signedEvent);
    primaryEventId ??= signedEvent.id;

    if (publishResults.success === 0) {
      throw new Error(
        `Failed to publish to any relay: ${publishResults.results.map((r) => r.error).join(', ')}`
      );
    }
  }

  return signedEvents;
};

/**
 * Wait for running uploads that add to the form (activities with `blocksPublish`, e.g. a photo
 * whose link goes into the text), so the post has them. Throws when one of them failed; a
 * failed upload no longer blocks, so publishing again posts without it.
 */
export const waitForUploads = async (
  messages: PublishMessages,
  onStep: (step: string) => void
): Promise<void> => {
  if (publishBlockers().length === 0) return;
  onStep(messages.stepUploads);
  const failed = await waitForPublishBlockers();
  if (failed.length > 0) throw new Error(messages.uploadsFailed(failed.map((a) => a.label)));
};

/** Rejects with `message` when `promise` hasn't settled after `ms` */
export const withTimeout = <T>(promise: Promise<T>, ms: number, message: string): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });

/** Publish hooks (e.g. a venue's wiki page) taking longer than this fail the submit */
export const PUBLISH_HOOKS_TIMEOUT_MS = 90_000;

export interface PublishWithHooksInput {
  manifest: NostrPostManifest;
  formData: Record<string, unknown>;
  pubkey: string;
  relays: string[] | undefined;
  /** Builds the post from form data (the composer's validateAndCoordinate) */
  coordinate: (formData: Record<string, unknown>) => ReturnType<typeof validateAndCoordinate>;
  messages: PublishMessages;
  /** Called with the step that starts (messages.stepHooks, messages.stepPublish) */
  onStep: (step: string) => void;
  /** Whether the signer still has an unanswered request */
  isSigning: () => boolean;
  /** The author's choices for actions that sign events, by step id (`publishSummaries`) */
  choices?: Record<string, boolean>;
  /** The app's advanced mode: the manifest may publish any kind (`kindPolicy`, #598) */
  advanced?: boolean;
  /**
   * A narrower output than the manifest's (`StrPost`'s `output`): the events as signed, after the
   * hooks and kind publishers changed them, are checked against it too (#705 review)
   */
  output?: ActionOutput;
}

/** What publishWithHooks published, and the after-publish steps that failed */
export interface PublishWithHooksResult {
  events: SignedEvent[];
  afterPublishErrors: Error[];
}

/**
 * Runs the manifest's `beforePublish` actions first (e.g. a venue's wiki page, within
 * PUBLISH_HOOKS_TIMEOUT_MS), then builds the post again with what they linked (e.g. a role's
 * mention line) and publishes it, then runs the `afterPublish` actions (e.g. saving the venue to
 * lists). Actions publish through `publishEvent`, each event checked against the action's output
 * contract first. A format without kinds (`kinds: []`) publishes no post.
 */
export const publishWithHooks = async (
  input: PublishWithHooksInput
): Promise<PublishWithHooksResult> => {
  const m = input.messages;
  const steps = { pubkey: input.pubkey, publish: publishEvent, choices: input.choices };
  input.onStep(m.stepHooks);
  const before = await withTimeout(
    runBeforePublish(input.manifest, input.formData, steps),
    PUBLISH_HOOKS_TIMEOUT_MS,
    m.hooksTimeout
  ).catch((error: unknown) => {
    // Timed out while the signer still had a request: say that's what it waited for
    if (input.isSigning() && error instanceof Error && error.message === m.hooksTimeout) {
      throw new Error(m.signerTimeout);
    }
    throw error;
  });
  const outcome = input.coordinate(before.formData);
  if ('validationError' in outcome) throw new Error('The post is invalid after publish hooks');
  input.onStep(m.stepPublish);
  // Each event's kind publisher adjusts it or adds events (a wiki page's content; Q20 on #698)
  const tagged = withTags(outcome.bundle, before.tags);
  const bundle = {
    ...tagged,
    events: await publishByKind(tagged.events, {
      post: input.manifest,
      values: before.formData,
      pubkey: input.pubkey,
    }),
  };
  const events = await signAndPublishBundle(bundle, input.relays, {
    advanced: input.advanced === true,
    ...(input.output ? { output: input.output } : {}),
  });
  input.onStep(m.stepAfterPublish);
  const afterPublishErrors = await runAfterPublish(input.manifest, before.formData, {
    ...steps,
    events,
  });
  return { events, afterPublishErrors };
};

/** Labels of the fields with a validation error, in manifest order */
export const invalidFieldLabels = (
  manifest: NostrPostManifest,
  errors: Record<string, string>
): string[] => manifest.fields.filter((field) => errors[field.id]).map(fieldLabel);
