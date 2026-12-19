/**
 * What the author agrees to in `StrPost` (#698, Q14; #598), as in <str-post-composer>: next to
 * Publish, the summaries of the actions that sign events of their own and the tickboxes of the
 * post type's settings that send data elsewhere (`renderPublishConsent`); at a field, its
 * settings that send data before Publish (`renderFieldConsent`). Publishing runs with the choices
 * and the post type as agreed to (unticked settings withheld). The choices are the `StrPost`'s
 * (`_picked`); the values and the post type are those of the `<str-render>` drawing it.
 */

import type { NostrPostManifest } from '@stufftr/manifest/types';
import { pickConsent } from '@stufftr/plugins/consent';
import { postValues } from '@stufftr/posts';
import { nothing, type TemplateResult } from 'lit';
import {
  type ComposerConsent,
  composerConsent,
  renderFieldConsent,
  renderPublishConsent,
} from '../composerConsent';

/** What consent reads and sets of a `StrPost` */
export interface ConsentPost extends HTMLElement {
  _picked: Record<string, boolean>;
  postType?: string;
}

/** The `<str-render>` drawing an element: its post type and runtime */
interface Drawing extends Element {
  post?: NostrPostManifest;
  _runtime?: { state(): Record<string, unknown>; set(path: string, value: unknown): void };
}

const drawingOf = (element: Element): Drawing | undefined => {
  const root = element.getRootNode();
  return root instanceof ShadowRoot ? (root.host as Drawing) : undefined;
};

/** The `StrPost` around an element (itself, else the nearest across shadow roots) */
const postAround = (element: Element): ConsentPost | undefined => {
  let node: Element | null = element;
  while (node) {
    const post = node.closest('str-post-form') as ConsentPost | null;
    if (post) return post;
    const root = node.getRootNode();
    node = root instanceof ShadowRoot ? root.host : null;
  }
  return undefined;
};

/** The manifest's address an outer `StrPost` loaded it from: consent is remembered by it */
const manifestRefOf = (post: Element): string | undefined => {
  const outer = drawingOf(post)?.getRootNode();
  const host = outer instanceof ShadowRoot ? (outer.host as ConsentPost) : undefined;
  return host?.postType ?? (post as ConsentPost).postType;
};

/** The consent of a `StrPost` for its values as they are; undefined until it's drawn */
export function postConsent(post: ConsentPost | undefined): ComposerConsent | undefined {
  if (!post) return undefined;
  const drawing = drawingOf(post);
  const manifest = drawing?.post;
  if (!drawing?._runtime || !manifest) return undefined;
  const values = postValues(drawing._runtime.state());
  const manifestRef = manifestRefOf(post);
  const state = { ...(manifestRef ? { manifestRef } : {}), picked: post._picked };
  return composerConsent(manifest, values, state, (id, checked) => {
    post._picked = pickConsent(manifest, state, id, checked);
  });
}

/** Next to Publish: the signing steps' summaries and the data settings' tickboxes */
export function renderPostConsent(post: ConsentPost): TemplateResult | typeof nothing {
  const consent = postConsent(post);
  const drawing = drawingOf(post);
  if (!consent || !drawing?.post || !drawing._runtime) return nothing;
  const runtime = drawing._runtime;
  return renderPublishConsent(drawing.post, postValues(runtime.state()), consent, (id, value) =>
    runtime.set(`/post/${id}`, value)
  );
}

/** At a field: its unticked before-Publish settings, and why it's off without one */
export function renderFieldConsentOf(
  frame: Element,
  fieldId: string
): TemplateResult | typeof nothing {
  const consent = postConsent(postAround(frame));
  return consent ? renderFieldConsent(consent, fieldId) : nothing;
}
