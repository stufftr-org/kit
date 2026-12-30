/**
 * @stufftr/web/render - The post a field is drawn in, as its frame reads it (#691): the post type
 * (for inputs that use other fields, e.g. the list field's `saveField`), the values of the fields
 * around it, setting another field's value, the kinds the chosen format writes; and what the
 * fields attached to a text field (`attachTo`) add to it: their toolbar buttons, completions while
 * typing (`@` mentions) and paste or drop handling. Moved here from the composer's field
 * rendering, so every post draws its fields one way. No elements: importing it loads none.
 */

import { spaces } from '@stufftr/local/private';
import { fieldsAttachedTo } from '@stufftr/manifest/manifestActions';
import { getActiveKinds } from '@stufftr/manifest/manifestMappings';
import type { NostrPostManifest, PostField } from '@stufftr/manifest/types';
import {
  type BelowTextAction,
  type CompletionAction,
  fieldActions,
  type TextEventAction,
  type ToolbarAction,
} from '@stufftr/plugins/actions';
import type { FieldActionContext, FieldActionSetting } from '@stufftr/plugins/types';
import { findEmoji } from '@stufftr/ui/emoji';
import type { Completer } from '../composerCompletion';
import { postFormat } from './postFormat';
import { drawingRender, FIELD_HOSTS, postsAround } from './postsAround';

/** A field frame as the fields around it see it */
export interface FrameOfPost extends HTMLElement {
  field?: PostField;
  value: unknown;
  requestUpdate(): void;
  /** Sets the frame's value as if the user had changed it */
  _changed(value: unknown): void;
}

/** What a post element (`<str-post>`, `<str-post-fields>`) offers the fields in it */
interface PostHost extends Element {
  /** Its post type, when it holds one (`<str-post-fields>`) */
  postManifest?: NostrPostManifest;
  /** The author, for inputs that use the user's data */
  pubkey?: string;
  uploadLater?: boolean;
  drafts?: boolean;
}

/** The post a field is in */
export interface FieldPost {
  /** The post type: the loader's, else one made of the fields drawn in the post */
  post: NostrPostManifest;
  /** The values of the post's fields now, by id */
  values: () => Record<string, unknown>;
  /** Sets a field's value, as its input would */
  set: (id: string, value: unknown) => void;
  /** The kinds the chosen format writes */
  activeKinds: number[];
  pubkey?: string;
  /** A post around offers "On Wi-Fi only" (`uploadLater`, #721) */
  uploadLater: boolean;
  /** A post around offers "Save draft": its files wait for publishing (#980) */
  drafts: boolean;
  /** The post can go to a private space open here: its files may wait to be encrypted (#790) */
  encryptFiles: boolean;
  /** Settings of the fields without what the author didn't tick (`agreedPost`); `post` has them */
  withheld?: ReadonlyMap<string, PostField['input']>;
  /** Those that can't work without it: off */
  off?: ReadonlySet<string>;
}

/** Whether an element's post can go to a private space: in a `StrPost`, which uploads what waits */
export const canEncryptFiles = (element: Element): boolean =>
  spaces().some((space) => !space.readonly) && postsAround(element).length > 0;

/** Whether the post an element is in can be saved as a draft: a post around it that says no wins */
export const offersDrafts = (element: Element): boolean => {
  const around = postsAround<PostHost>(element);
  return around.length > 0 && around.every((post) => post.drafts !== false);
};

/** The field frames drawn in `post` (its own, not those of a post or a group's row inside it) */
export function framesOf(post: Element): FrameOfPost[] {
  const inner = post.shadowRoot?.querySelector('str-render')?.shadowRoot;
  const roots = [post, post.shadowRoot, inner];
  return roots
    .flatMap((root) => (root ? [...root.querySelectorAll('str-field-frame')] : []))
    .filter((frame) => postsAround(frame, FIELD_HOSTS)[0] === post) as unknown as FrameOfPost[];
}

/** The post `frame` is drawn in, or none outside a post */
export function fieldPostOf(frame: Element): FieldPost | undefined {
  const host = postsAround<PostHost>(frame, FIELD_HOSTS)[0];
  if (!host) return undefined;
  const frames = framesOf(host);
  const fields = frames.flatMap((f) => (f.field ? [f.field] : []));
  const drawn = drawingRender(frame)?.post;
  const loaded =
    host.postManifest ??
    (drawn && fields.every((f) => drawn.fields.some((g) => g.id === f.id)) ? drawn : undefined);
  const post = loaded ?? { id: '', version: '', fields };
  const format = postFormat(host);
  return {
    post,
    values: () =>
      Object.fromEntries(frames.flatMap((f) => (f.field ? [[f.field.id, f.value]] : []))),
    set: (id, value) => frames.find((f) => f.field?.id === id)?._changed(value),
    activeKinds: getActiveKinds(post, format ? { selectedFormatId: format } : {}),
    ...(host.pubkey ? { pubkey: host.pubkey } : {}),
    uploadLater: postsAround<PostHost>(frame, FIELD_HOSTS).some((p) => p.uploadLater),
    drafts: offersDrafts(frame),
    encryptFiles: canEncryptFiles(frame),
  };
}

/** The fields attached to `field` (their `attachTo`), shown with it, not where they are placed */
export const attachedFields = (at: FieldPost, field: PostField): PostField[] =>
  fieldsAttachedTo(at.post, field.id).filter((f) => f.visibility?.edit !== 'hidden');

/** Those that may do something: not the ones a setting left unticked turns off */
const workingFields = (at: FieldPost, field: PostField): PostField[] =>
  attachedFields(at, field).filter((attached) => !at.off?.has(attached.id));

/** Whether `field` is attached to a text field of its post */
export const isAttachedField = (field: PostField): boolean => typeof field.attachTo === 'string';

/** A toolbar button of an attached field, bound to the post */
export interface BoundFieldAction {
  id: string;
  icon: string;
  label: string;
  run: () => void | Promise<void>;
  setting?: FieldActionSetting;
  runLabel?: string;
  dropLabel?: string;
  dropFiles?: (files: File[]) => void | Promise<void>;
  /** The "On Wi-Fi only" switch: only where the post offers it */
  uploadLater?: { label: string; hint?: string };
  /** The "Encrypt, for a private space" switch: only where the post can go to one */
  encryptFiles?: { label: string; hint?: string };
}

/** The toolbar buttons of an attached field (its plugin's `field-toolbar` actions) */
const toolbarButtons = (attached: PostField) =>
  fieldActions<ToolbarAction>(attached.uiPlugin, { place: 'field-toolbar' }).flatMap((a) =>
    a.buttons(attached)
  );

/** An attached field whose plugin adds its own toolbar buttons (media's "Add media") */
export const hasOwnActions = (field: PostField): boolean => toolbarButtons(field).length > 0;

/** The toolbar buttons of the fields attached to `field`, bound to its post */
export function toolbarActions(at: FieldPost, field: PostField): BoundFieldAction[] {
  return workingFields(at, field).flatMap((attached) =>
    toolbarButtons(attached).map((action) => {
      const context = (): FieldActionContext => ({
        field: attached,
        targetField: field,
        formData: at.values(),
        getFormData: at.values,
        onUpdateField: at.set,
        uploadLater: at.uploadLater,
        encryptFiles: at.encryptFiles,
        drafts: at.drafts,
      });
      const { onDropFiles } = action;
      return {
        id: action.id,
        icon: action.icon,
        label: action.label,
        setting: action.setting,
        runLabel: action.runLabel,
        dropLabel: action.dropLabel,
        uploadLater: at.uploadLater ? action.uploadLater : undefined,
        encryptFiles: at.encryptFiles ? action.encryptFiles : undefined,
        dropFiles: onDropFiles ? (files: File[]) => onDropFiles(files, context()) : undefined,
        run: () => action.onClick(context()),
      };
    })
  );
}

/** The elements under a text field: the attached fields' `field-below` actions */
export const belowText = (
  at: FieldPost,
  field: PostField
): { tagName: string; field: PostField }[] =>
  attachedFields(at, field).flatMap((attached) =>
    fieldActions<BelowTextAction>(attached.uiPlugin, { place: 'field-below' }).map(
      ({ tagName }) => ({ tagName, field: attached })
    )
  );

/** Completions while typing (`@` mentions): the attached fields' `completion` actions */
export const textCompleters = (at: FieldPost, field: PostField): Completer[] =>
  workingFields(at, field).flatMap((attached) =>
    fieldActions<CompletionAction>(attached.uiPlugin, { trigger: 'completion' }).map((action) => ({
      trigger: action.prefix,
      search: (query: string, f: PostField) => action.run({ query, field: f }),
      field: attached,
    }))
  );

/** Emoji after a `:` (`:thumbsup`), in every text field */
export const emojiCompleter = (field: PostField): Completer => ({
  trigger: ':',
  search: async (query) =>
    (await findEmoji(query)).map(({ emoji, shortcode }) => ({
      label: `${emoji} :${shortcode}:`,
      insert: emoji,
    })),
  field,
  quiet: true,
});

/** Paste or drop on a text field: the attached fields' `paste` or `drop` actions; none: undefined */
export function textEventHandler(
  at: FieldPost,
  field: PostField,
  trigger: 'paste' | 'drop'
): ((event: ClipboardEvent | DragEvent) => void) | undefined {
  const bound = workingFields(at, field).flatMap((attached) =>
    fieldActions<TextEventAction>(attached.uiPlugin, { trigger }).map((action) => ({
      action,
      attached,
    }))
  );
  if (bound.length === 0) return undefined;
  return (event) => {
    for (const { action, attached } of bound) {
      void action.run({
        event,
        text: field,
        formData: at.values(),
        getFormData: at.values,
        onUpdateField: at.set,
        attachedField: attached,
        uploadLater: at.uploadLater,
        encryptFiles: at.encryptFiles,
        drafts: at.drafts,
      });
    }
  };
}
