/**
 * A post's Form / JSON switch (#560 step 5, from its "⋯" menu, composing and editing): its values as
 * JSON (`{ "rating": 4, "review": "…" }`), editable and pasteable. Each change that parses to an
 * object becomes the form's values, checked against the fields as the form is:
 * their errors are listed under the text. For the manifest of manifests the values are the
 * envelope, so this is the manifest editor's JSON mode.
 */

import { NOBODY_PUBKEY } from '@stufftr/core/nostr/event';
import { findJsonObject } from '@stufftr/manifest/formJson';
import { buildPostEvents, postValues, valuesFromEvents } from '@stufftr/posts';
import type { JsonCodec } from '@stufftr/render/manifestForm';
import { html, nothing, type TemplateResult } from 'lit';
import { isEvent, mayBeOther, openOther } from './postOther';
import { postPublishing, postSettings, publishedType } from './postSettings';
import { drawingRender, postsAround, postValuesOf } from './postsAround';

/** What the switch needs of its `StrPost` */
export interface JsonPost extends HTMLElement {
  _asJson: boolean;
  _jsonText?: string;
  /** The values as typing left them: changed since (from outside, e.g. Migrate), the text follows */
  _jsonValues?: string;
  _jsonProblem?: string;
  /** Whether the text last typed became the form's values (its problem a note, not a refusal) */
  _jsonApplied?: boolean;
  /** While the text opens as another post type */
  _jsonOpening?: boolean;
  _m: {
    jsonHint: string;
    jsonLoad: string;
    jsonDrop: string;
    notJson: (problem: string) => string;
    jsonRefused: (problem: string) => string;
    jsonUnknownKeys: (keys: readonly string[]) => string;
    jsonNoFields: (keys: readonly string[]) => string;
    jsonOtherKind: (kind: number) => string;
    jsonOpening: string;
    jsonNotOpened: (problem: string) => string;
  };
  requestUpdate(): void;
}

/** The codec of the post or a post around it (the app's, outside the drawn post type) */
const codecOf = (post: JsonPost): JsonCodec | undefined =>
  postsAround<Element & { jsonCodec?: JsonCodec }>(post).find((p) => p.jsonCodec)?.jsonCodec;

/** Switches between the form and its values as JSON */
export function toggleJson(post: JsonPost): void {
  post._asJson = !post._asJson;
  post._jsonText = undefined;
  post._jsonProblem = undefined;
}

/** Why the text shown isn't what the form holds: saving or publishing would lose it (#998) */
export const jsonNotInForm = (post: JsonPost): string | undefined => {
  if (!post._asJson) return undefined;
  if (post._jsonOpening) return post._m.jsonOpening;
  return post._jsonApplied ? undefined : post._jsonProblem;
};

/** The text: as typed while the values are as typing left them, else the form's values */
const textOf = (post: JsonPost): string => {
  const values = postValuesOf(drawingRender(post));
  if (post._jsonText !== undefined && JSON.stringify(values) === post._jsonValues)
    return post._jsonText;
  post._jsonText = undefined;
  post._jsonProblem = undefined;
  const codec = codecOf(post);
  return JSON.stringify(codec ? codec.toJson(values) : values, null, 2);
};

type Made =
  | { success: true; data: Record<string, unknown>; problem?: string }
  | { success: false; error: string };

/**
 * Values by field from the text (#691, round 7): an event of the post type is read as editing
 * reads it (`valuesFromEvents`); any key that isn't a field is named, never dropped silently (#670)
 */
function byFields(post: JsonPost, json: Record<string, unknown>): Made {
  const type = drawingRender(post)?.post;
  if (!type) return { success: true, data: { ...json } };
  if (isEvent(json)) {
    const kinds = new Set(type.fields.flatMap((field) => field.mapTo.map((t) => t.kind)));
    if (!kinds.has(json.kind)) return { success: false, error: post._m.jsonOtherKind(json.kind) };
    return { success: true, data: postValues({ post: valuesFromEvents(type, [json]) }) };
  }
  const ids = new Set(type.fields.map((field) => field.id));
  const unknown = Object.keys(json).filter((key) => !ids.has(key));
  const data = Object.fromEntries(Object.entries(json).filter(([key]) => ids.has(key)));
  if (unknown.length > 0 && Object.keys(data).length === 0)
    return { success: false, error: post._m.jsonNoFields(unknown) };
  return unknown.length > 0
    ? { success: true, data, problem: post._m.jsonUnknownKeys(unknown) }
    : { success: true, data };
}

/** The JSON of the text; an AI's answer around it is left out, unless the text is JSON begun */
function parsed(text: string): unknown {
  const found = /^\s*[{[]/.test(text) ? undefined : findJsonObject(text);
  return found?.success ? found.data : JSON.parse(text);
}

/** Typed, pasted or loaded: another post type's opens in that one (`openOther`), else its values */
function given(post: JsonPost, text: string): void {
  let json: unknown;
  try {
    json = parsed(text);
  } catch {
    // `typed` says why
  }
  if (codecOf(post) || !mayBeOther(post, json)) {
    typed(post, text);
    return;
  }
  post._jsonOpening = true;
  void openOther(post, json).then(
    (isOpen) => {
      post._jsonOpening = false;
      if (!isOpen) typed(post, text);
    },
    // Its editor's code couldn't be loaded, e.g. an open page's after a new version was published
    (error) => {
      post._jsonOpening = false;
      notApplied(post, text, post._m.jsonNotOpened(reason(error)));
      post.requestUpdate();
    }
  );
}

/** Loads a file as if its text were pasted */
async function loadFile(post: JsonPost, [file]: readonly File[]): Promise<void> {
  if (file) given(post, await file.text());
}

const reason = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** Keeps the text beside the values it didn't become, and why */
function notApplied(post: JsonPost, text: string, problem: string): void {
  post._jsonText = text;
  post._jsonApplied = false;
  post._jsonValues = JSON.stringify(postValuesOf(drawingRender(post)));
  post._jsonProblem = problem;
}

/** Typed: kept as typed, and the form's values when it is an object */
function typed(post: JsonPost, text: string): void {
  post._jsonText = text;
  try {
    const values = parsed(text);
    if (typeof values !== 'object' || values === null || Array.isArray(values)) {
      throw new Error('{ … }');
    }
    // As the composer's `restart` sets them (`restartPost`); what the codec refuses, not at all
    const json = values as Record<string, unknown>;
    const codec = codecOf(post);
    const made: Made = codec ? codec.fromJson(json) : byFields(post, json);
    post._jsonProblem = made.success ? made.problem : post._m.jsonRefused(made.error);
    post._jsonApplied = made.success;
    if (made.success) drawingRender(post)?.runtime?.set('/post', made.data);
    // A pasted event is read once: the text shows the values it gave, editable as such
    if (made.success && !codec && isEvent(json)) post._jsonText = undefined;
    post._jsonValues = JSON.stringify(postValuesOf(drawingRender(post)));
  } catch (error) {
    notApplied(post, text, post._m.notJson(reason(error)));
  }
  post.requestUpdate();
}

/** The fields' errors, as the form shows them (`/post/<field>`: its messages) */
const fieldErrors = (post: JsonPost): string[] => {
  const runtime = drawingRender(post)?.runtime as
    | { validateAll?: () => { errors: Record<string, string[]> } }
    | undefined;
  const errors = runtime?.validateAll?.().errors ?? {};
  return Object.entries(errors).flatMap(([path, messages]) =>
    messages.map((message) => `${path.replace(/^\/post\//, '')}: ${message}`)
  );
};

export function renderPostJson(post: JsonPost): TemplateResult {
  // First: values changed from outside drop the typed text and its problem
  const text = textOf(post);
  const problem = post._jsonProblem;
  // The fields' errors too when the text became the values (keys left out are only a note)
  const errors = problem && !post._jsonApplied ? [] : fieldErrors(post);
  void import('@stufftr/ui/web/drop-zone');
  return html`<div class="post-json" part="json">
    <span class="str-hint">${post._m.jsonHint}</span>
    <str-drop-zone
      exportparts="button"
      label=${post._m.jsonLoad}
      hint=${post._m.jsonDrop}
      accept=".json,application/json,text/plain"
      @files=${(e: CustomEvent<File[]>) => {
        e.stopPropagation();
        void loadFile(post, e.detail);
      }}
    ></str-drop-zone>
    <textarea
      class="str-input str-code"
      part="input"
      rows="12"
      spellcheck="false"
      .value=${text}
      @input=${(e: Event) => given(post, (e.target as HTMLTextAreaElement).value)}
    ></textarea>
    ${problem ? html`<span class="str-message str-error" part="error" role="alert">${problem}</span>` : nothing}
    ${
      errors.length > 0
        ? html`<ul class="str-message str-error" part="error">${errors.map((e) => html`<li>${e}</li>`)}</ul>`
        : nothing
    }
  </div>`;
}

/** An event the post would publish, unsigned: what the "⋯" menu's "Event to publish" shows */
export interface UnsignedPreview {
  kind: number;
  tags: string[][];
  content: string;
}

/** What building the post's events takes besides its values (`buildPostEvents`'s options) */
function buildOptions(post: HTMLElement) {
  const settings = postSettings(postPublishing(post));
  return {
    pubkey: NOBODY_PUBKEY,
    selectedFormatId: settings.format ?? '',
    ...(settings.manifestRef ? { manifestRef: settings.manifestRef } : {}),
    ...(settings.dTag ? { dTag: settings.dTag } : {}),
    ...(settings.eventTitle ? { eventTitle: settings.eventTitle } : {}),
    ...settings.replyTo,
    ...(settings.extraTags ? { extraTags: settings.extraTags } : {}),
    ...(settings.aiDraft ? { aiDraft: true } : {}),
    ...(settings.advanced ? { advanced: true } : {}),
  };
}

/** The post's values and settings as text: whether what it would publish changed */
export const publishInputs = (post: HTMLElement | undefined): string =>
  post ? JSON.stringify([postValuesOf(drawingRender(post)), buildOptions(post)]) : '';

/**
 * The events the post's values would publish now, built as publishing builds them
 * (`buildPostEvents`, with the post's own settings: format, reply, d-tag, manifest link), or why
 * they can't be yet; files not uploaded yet are as the form holds them (#560)
 */
export function unsignedEvents(
  post: HTMLElement
): { events: UnsignedPreview[] } | { problems: string[] } {
  const render = drawingRender(post);
  if (!render?.post) return { events: [] };
  // A post the app publishes itself (e.g. a manifest): its publisher's events
  const publishing = postPublishing(post);
  const own = publishing?.publisher?.unsigned;
  if (own) return own({ values: postValuesOf(render) });
  const type = publishedType(publishing, render.post);
  const built = buildPostEvents(type, postValuesOf(render), buildOptions(post));
  if ('bundle' in built) {
    return {
      events: built.bundle.events.map(({ kind, tags, content }) => ({ kind, tags, content })),
    };
  }
  const error = built.validationError;
  if (!error) return { events: [] };
  return error.type === 'manifest'
    ? { problems: [error.message] }
    : {
        problems: [
          ...Object.entries(error.errors).map(([field, message]) => `${field}: ${message}`),
          ...(error.message ? [error.message] : []),
        ],
      };
}
