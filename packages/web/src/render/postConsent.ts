/**
 * What the author agrees to in `StrPost` (#698, Q14; #598): next to
 * Publish, the summaries of the actions that sign events of their own and the tickboxes of the
 * post type's settings that send data elsewhere (`renderPublishConsent`); at a field, its
 * settings that send data before Publish (`renderFieldConsent`). Publishing runs with the choices
 * and the post type as agreed to (unticked settings withheld). The choices are the `StrPost`'s
 * (`_picked`); the values and the post type are those of the `<str-render>` drawing it.
 */

import { destinationOf } from '@stufftr/local/private';
import { pickConsent } from '@stufftr/plugins/consent';
import type { SignedEvent } from '@stufftr/signer';
import { nothing, type TemplateResult } from 'lit';
import {
  type ComposerConsent,
  composerConsent,
  renderFieldConsent,
  renderPublishConsent,
} from '../composerConsent';
import { type FieldPost, fieldPostOf, framesOf } from './fieldPost';
import { drawingRender, FIELD_HOSTS, postsAround, postValuesOf } from './postsAround';

/** What consent reads and sets of a `StrPost` */
export interface ConsentPost extends HTMLElement {
  _picked: Record<string, boolean>;
  postType?: string;
}

/** The manifest's address an outer `StrPost` loaded it from: consent is remembered by it */
const manifestRefOf = (post: Element): string | undefined => {
  const outer = drawingRender(post)?.getRootNode();
  const host = outer instanceof ShadowRoot ? (outer.host as ConsentPost) : undefined;
  return host?.postType ?? (post as ConsentPost).postType;
};

/** The consent of a `StrPost` for its values as they are; undefined until it's drawn */
export function postConsent(post: ConsentPost | undefined): ComposerConsent | undefined {
  if (!post) return undefined;
  const drawing = drawingRender(post);
  const manifest = drawing?.post;
  if (!drawing?.runtime || !manifest) return undefined;
  const values = postValuesOf(drawing);
  const manifestRef = manifestRefOf(post);
  const state = { ...(manifestRef ? { manifestRef } : {}), picked: post._picked };
  return composerConsent(manifest, values, state, (id, checked) => {
    post._picked = pickConsent(manifest, state, id, checked);
    // Their inputs follow: another server, photos without their location
    for (const frame of framesOf(post)) frame.requestUpdate();
  });
}

/**
 * The post a field is in, as its author agreed to it: what its input and the fields attached to it
 * work with (#880). A group's rows have the fields the group got, so theirs are agreed to already
 */
export function agreedPost(frame: Element): FieldPost | undefined {
  const at = fieldPostOf(frame);
  const host = postsAround<ConsentPost>(frame, FIELD_HOSTS)[0];
  const consent = host?.localName === 'str-post' ? postConsent(host) : undefined;
  if (!at || !consent) return at;
  const inputs = new Map(consent.manifest.fields.map((field) => [field.id, field.input]));
  const asked = drawingRender(frame)?.post?.fields ?? [];
  const withheld = new Map(
    asked.flatMap(({ id, input }) =>
      inputs.get(id) === input ? [] : [[id, inputs.get(id)] as const]
    )
  );
  const off = new Set(Object.keys(consent.disabled));
  const fields = at.post.fields.map((field) =>
    withheld.has(field.id) ? { ...field, input: withheld.get(field.id) } : field
  );
  return { ...at, post: withheld.size > 0 ? { ...at.post, fields } : at.post, withheld, off };
}

/**
 * Whether it suggests changes to a private post (its `publisher` comments on the event): the pages
 * its actions make would be public, so they don't run (`publishUpdateComment`) and aren't offered
 */
const suggestsOnPrivate = (post: Element): boolean =>
  postsAround<Element & { publisher?: unknown; event?: SignedEvent }>(post).some(
    (around) => around.publisher && around.event && destinationOf(around.event) !== ''
  );

/** Next to Publish: the signing steps' summaries and the data settings' tickboxes */
export function renderPostConsent(post: ConsentPost): TemplateResult | typeof nothing {
  const consent = postConsent(post);
  const drawing = drawingRender(post);
  const runtime = drawing?.runtime;
  if (!consent || !drawing?.post || !runtime) return nothing;
  const change = (id: string, value: unknown) => runtime.set(`/post/${id}`, value);
  const values = suggestsOnPrivate(post) ? {} : postValuesOf(drawing);
  return renderPublishConsent(drawing.post, values, consent, change);
}

/** At a field (and the fields attached to it): its unticked before-Publish settings, and why it's off without one */
export function renderFieldConsentOf(
  frame: Element,
  fieldId: string,
  attached: readonly string[] = []
): TemplateResult | typeof nothing {
  const consent = postConsent(postsAround<ConsentPost>(frame)[0]);
  return consent ? renderFieldConsent(consent, fieldId, attached) : nothing;
}
