/**
 * <str-field-frame>: one field of a post as `<str-render>` draws it (#695, #697): its label,
 * description and error around its input (compose, edit) or its view. A field plugin's element
 * (`inputTagName`, `viewTagName`) is drawn inside it; the built-in fields (`text`, `textarea`,
 * `number`, `select`, `checkbox`, which have no element) as native inputs (a number within its
 * schema's `minimum` and `maximum`, on its input's `step`). Takes `.field` (the loader's
 * `PostField`), `.value`, `.error` and `.mode`; fires `str-value-changed` (detail `{ value }`),
 * the plugin's own or its native input's. Parts: `label`, `label-hint` (`metadata.hint`, code text after the label while composing),
 * `hint`, `input`, `error`, `warning`.
 *
 * Beyond its value's checks (#560), a field's plugin may have a `check` (run on each change, the
 * latest wins) and its input may fire `str-field-issues` (detail `{ errors?, warnings? }`, texts;
 * `.warnings` sets warnings too). Their errors show as the field's error, their warnings under it;
 * the frame fires them on to its post as one `str-field-issues`, which refuses to publish while a
 * field has errors and asks first while one has warnings.
 *
 * In view mode an empty field isn't drawn while the posts around it keep `hideEmpty` on (Q13);
 * nor a field a post around it lists in `hideFields` (Q12). Either sets the attribute `omitted`.
 * A field that fills the event's content is shown without its label, as a post's text is (#698);
 * one that is only a part of JSON content (`path`) keeps it (#473).
 *
 * In its post (`fieldPost`): a plugin's input gets the post type (`.manifest`), the values around
 * it (`.formData`), the kinds the chosen format writes (`.activeKinds`) and the author
 * (`.pubkey`). The fields attached to a text field (`attachTo`) show as a toolbar above it (their
 * plugins' buttons), with their completions and paste or drop handling; an attached field draws
 * no input of its own while composing, unless its plugin has its own buttons and it has a value
 * (the photos added). Part `toolbar` too.
 */

import { isWebUrl } from '@stufftr/core/helpers/url';
import { isEmptyValue } from '@stufftr/core/helpers/values';
import { fieldOptionLabel, fieldOptions, optionLabel } from '@stufftr/manifest/enumOptions';
import { fieldDescription, fieldLabel } from '@stufftr/manifest/manifest';
import { requiredFieldText } from '@stufftr/manifest/schemaMessages';
import type { PostField } from '@stufftr/manifest/types';
import { fitNumber, numberLimits } from '@stufftr/manifest/valueSchema';
import { getField } from '@stufftr/plugins/fields';
import type { RenderMode } from '@stufftr/render/components';
import { hidesEmptyField, hidesField } from '@stufftr/render/hideEmpty';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { takeDroppedFiles } from '@stufftr/ui/web/file-drop';
import { html, nothing, type TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import { html as staticHtml, unsafeStatic } from 'lit/static-html.js';
import { renderEnumInput } from '../composerEnum';
import { fileTakerOf } from '../composerFiles';
import { FIELD_ISSUES_EVENT, type FieldIssues, issuesOf } from './fieldIssues';
import {
  attachedFields,
  belowText,
  canEncryptFiles,
  type FieldPost,
  fieldPostOf,
  framesOf,
  hasOwnActions,
  isAttachedField,
  offersDrafts,
  textCompleters,
  textEventHandler,
  toolbarActions,
} from './fieldPost';
import { fieldToolbar } from './fieldToolbar';
import { FIELD_HOSTS, inPublicPost, postsAround } from './postsAround';
import '../noteText';
import { fieldFrameStyles } from './fieldFrameStyles';
import { renderFieldFormatPicker } from './formatPickerPart';
import { agreedPost, renderFieldConsentOf } from './postConsent';

/** What a field frame reads of the posts around it */
interface PostAround {
  hideEmpty?: boolean;
  hideFields?: string[];
  /** Fields shown with their value, not editable (a preset's "Fixed", Q19 on #698) */
  readonlyFields?: string[];
  /** A file field offers "Upload later" (<str-post>'s `upload-later`) */
  uploadLater?: boolean;
}

/**
 * A plugin's tag name when it is a custom element's (lowercase, with a hyphen): it goes into the
 * template as markup (`unsafeStatic`), so anything else isn't drawn (#705)
 */
const customTag = (tag: string | undefined): string | undefined =>
  tag && /^[a-z][a-z0-9._]*-[a-z0-9._-]*$/.test(tag) ? tag : undefined;

/** A value as a native input shows it */
const shown = (value: unknown): string =>
  value === undefined || value === null ? '' : String(value);

/** Example input shown in an empty text or number input */
const placeholder = (field: PostField) => field.metadata?.placeholder ?? nothing;

/** Short code text after the label while composing (`metadata.hint`, Q39 on #691) */
const labelHint = (field: PostField) => {
  const hint = field.metadata?.hint;
  return hint && hint !== fieldLabel(field)
    ? html` <code class="label-hint" part="label-hint">${hint}</code>`
    : nothing;
};

/** A text that is a web address and nothing else: shown as a link */
const isAddressOnly = (value: unknown): value is string =>
  isWebUrl(value) && !/[\s<>"]/.test(value);

/** Whether the same settings are withheld (none: empty) */
const sameWithheld = (a: FieldPost['withheld'] = new Map(), b: FieldPost['withheld'] = new Map()) =>
  a.size === b.size && [...a].every(([id, input]) => b.get(id) === input);

/** Whether an input's value is the one the frame has: both empty, or equal as JSON */
const sameValue = (a: unknown, b: unknown): boolean =>
  (isEmptyValue(a) && isEmptyValue(b)) || JSON.stringify(a) === JSON.stringify(b);

@customElement('str-field-frame')
export class StrFieldFrame extends StrElement {
  static override styles = [...strStyles, ...fieldFrameStyles];

  @property({ attribute: false }) field?: PostField;
  @property({ attribute: false }) value: unknown;
  @property({ attribute: false }) error?: string;
  /** What doesn't block publishing: shown under the field (#560) */
  @property({ attribute: false }) warnings: readonly string[] = [];
  @property({ attribute: false }) mode: RenderMode = 'compose';

  /** The input's errors (`str-field-issues`) and the plugin's `check` result */
  @state() _inputErrors: readonly string[] = [];
  @state() _checked: FieldIssues = { errors: [], warnings: [] };
  _checking = 0;
  /**
   * Changed by the user: until then an empty required field isn't said to be required, only when
   * Publish refused it (`error`; #691, round 7). An empty value isn't checked at all
   */
  @state() _touched = false;

  /** Its post started again (published, a draft opened or deleted, filled): untouched, unchecked */
  _restart(): void {
    this._checking++;
    this._checked = { errors: [], warnings: [] };
    this._inputErrors = [];
    this._touched = false;
  }

  constructor() {
    super();
    // Anywhere on the field, not only on its text or its drop zone
    takeDroppedFiles(this, () => {
      const taker = this.mode === 'view' ? undefined : fileTakerOf(this);
      return taker && ((files) => void taker.addFiles(files));
    });
    // A plugin's input changed it: touched, unless it only said the value it has (drawn first)
    this.addEventListener('str-value-changed', (e) => {
      if (e.composedPath()[0] === this) return;
      const value = (e as CustomEvent<{ value?: unknown }>).detail?.value;
      if (!sameValue(value, this.value)) this._touched = true;
    });
    // From the plugin's input: kept, and sent on to the post with the check's
    this.addEventListener(FIELD_ISSUES_EVENT, (e) => {
      if (e.composedPath()[0] === this) return;
      e.stopPropagation();
      const { errors, warnings } = issuesOf(e);
      this._inputErrors = errors;
      this.warnings = warnings;
    });
  }

  /** All it found: the input's and the check's */
  _issues(): FieldIssues {
    return {
      errors: [...this._inputErrors, ...this._checked.errors],
      warnings: [...this.warnings, ...this._checked.warnings],
    };
  }

  /** Runs the plugin's `check` on the value (an empty one has nothing to check); a later run wins */
  async _check(field: PostField): Promise<void> {
    const check = field.uiPlugin ? getField(field.uiPlugin)?.check : undefined;
    if (!check || this.mode === 'view') return;
    const run = ++this._checking;
    if (isEmptyValue(this.value)) {
      this._checked = { errors: [], warnings: [] };
      return;
    }
    const values = { ...(this._at?.values() ?? {}), [field.id]: this.value };
    const found = await Promise.resolve()
      .then(() => check(this.value, field, { values }))
      .catch((error: unknown) => ({
        errors: [error instanceof Error ? error.message : String(error)],
        warnings: [],
      }));
    if (run === this._checking) this._checked = found;
  }

  /** The posts around the frame (and the forms of a group's rows), across shadow roots */
  _posts(): PostAround[] {
    return postsAround<Element & PostAround>(this, FIELD_HOSTS);
  }

  /** An attached field while composing: its text field's toolbar button, drawn only with its own buttons and a value, wherever it is placed (UI finding 4.1 on #691) */
  _attachedHidden(at: FieldPost | undefined): boolean {
    const field = this.field;
    if (!field || !at || this.mode === 'view' || !isAttachedField(field)) return false;
    if (!at.post.fields.some((f) => f.id === field.attachTo)) return false;
    return !(hasOwnActions(field) && !isEmptyValue(this.value));
  }

  override willUpdate(changed: Map<string, unknown>): void {
    // Shown, or another field: what was found for the last one goes, a check on its way too (#705)
    const field = changed.get('field') as PostField | undefined;
    const fieldChanged = changed.has('field') && field !== undefined && field.id !== this.field?.id;
    if ((changed.has('mode') && this.mode === 'view') || fieldChanged) {
      this._checking++;
      this._checked = { errors: [], warnings: [] };
      this._inputErrors = [];
      this._touched = false;
      this.warnings = [];
    }
    const posts = this._posts();
    const before = this._at;
    const at = this.mode === 'view' ? fieldPostOf(this) : agreedPost(this);
    // The same post type while its fields and what's withheld stay: inputs that load from it don't
    // load again
    const same =
      before &&
      at &&
      sameWithheld(before.withheld, at.withheld) &&
      before.post.fields.map((f) => f.id).join('\n') === at.post.fields.map((f) => f.id).join('\n');
    this._at = same && at ? { ...at, post: before.post } : at;
    const hidden =
      this._attachedHidden(this._at) ||
      hidesField(
        this.mode,
        this.field?.id ?? '',
        posts.map((post) => post.hideFields)
      ) ||
      hidesEmptyField(
        this.mode,
        this.value,
        posts.map((post) => post.hideEmpty)
      );
    this.toggleAttribute('omitted', hidden);
  }

  /** The post the field is in, as of the last update */
  _at?: FieldPost;

  /** A change of value: the fields around it that read the post's values draw again */
  override updated(changed: Map<string, unknown>): void {
    if ((changed.has('value') || changed.has('field')) && this.field) void this._check(this.field);
    if (changed.has('warnings') || changed.has('_inputErrors') || changed.has('_checked'))
      this.dispatchEvent(
        new CustomEvent(FIELD_ISSUES_EVENT, {
          detail: this._issues(),
          bubbles: true,
          composed: true,
        })
      );
    if (!changed.has('value') || changed.get('value') === undefined) return;
    const host = postsAround(this, FIELD_HOSTS)[0];
    if (!host) return;
    for (const frame of framesOf(host))
      if (frame !== this) (frame as StrFieldFrame).requestUpdate();
  }

  _changed(value: unknown): void {
    this._touched = true;
    this.value = value;
    this.dispatchEvent(new CustomEvent('str-value-changed', { detail: { value } }));
  }

  /** A plugin's element, or a native input for a built-in field */
  _input(asked: PostField): TemplateResult {
    const { off, withheld, post } = this._at ?? {};
    // It can't work without a setting that isn't ticked: only the value it has
    if (off?.has(asked.id)) return isEmptyValue(this.value) ? html`` : this._view(asked);
    // With the settings its author agreed to (#880)
    const agreed = withheld?.has(asked.id) && post?.fields.find((f) => f.id === asked.id);
    const field = agreed || asked;
    const plugin = field.uiPlugin ? getField(field.uiPlugin) : undefined;
    const inputTag = customTag(plugin?.inputTagName);
    if (inputTag) {
      const tag = unsafeStatic(inputTag);
      // Its `str-value-changed` bubbles out of the frame as the field's
      const at = this._at;
      const uploadLater = at?.uploadLater ?? this._posts().some((post) => post.uploadLater);
      // The post too, for inputs that use other fields (the list field's `saveField`)
      return staticHtml`<${tag} .value=${this.value} .field=${field} .error=${this.error} .uploadLater=${uploadLater} .encryptFiles=${at?.encryptFiles ?? canEncryptFiles(this)} .drafts=${at?.drafts ?? offersDrafts(this)}
        .manifest=${at?.post} .formData=${at?.values() ?? {}} .activeKinds=${at?.activeKinds ?? []} .pubkey=${at?.pubkey}></${tag}>`;
    }
    const id = `input-${field.id}`;
    if (field.uiPlugin === 'textarea') return this._textarea(field, id);
    switch (field.type) {
      case 'number':
        return this._number(field, id);
      case 'boolean':
        // Box and label on one line (UI finding 4 on #691); `_label` leaves it out
        return html`<label class="str-checkbox ${field.required ? 'str-required' : ''}" part="label"><input
          id=${id} type="checkbox" part="input" .checked=${live(this.value === true)} @change=${(
            e: Event
          ) =>
            this._changed(
              (e.target as HTMLInputElement).checked
            )} />${fieldLabel(field)}${labelHint(field)}</label>`;
      case 'enum':
        return renderEnumInput(field, this.value, (value) =>
          this._changed(value === '' ? null : value)
        );
      case 'enum[]':
        return this._choices(field);
      default:
        return html`<input id=${id} class="str-input" part="input" type="text" placeholder=${placeholder(field)} .value=${live(shown(this.value))} @input=${(
          e: Event
        ) => this._changed((e.target as HTMLInputElement).value)} />`;
    }
  }

  /**
   * A text: with the completions and paste or drop handling of the fields attached to it. Kept as
   * it's typed, not on leaving it: a pasted photo adds to the value, and a redraw shows the value
   */
  _textarea(field: PostField, id: string): TemplateResult {
    const at = this._at;
    const completers = at ? textCompleters(at, field) : [];
    const paste = at ? textEventHandler(at, field, 'paste') : undefined;
    const drop = at ? textEventHandler(at, field, 'drop') : undefined;
    if (completers.length > 0) {
      // Loaded on first use: the element upgrades and takes the properties set before
      void import('../composerCompletion');
      return html`<str-completing-textarea field-id=${id} part="input" placeholder=${placeholder(field)} .value=${shown(this.value)} .completers=${completers}
        .onInput=${(text: string) => this._changed(text)} .onPaste=${paste} .onDrop=${drop}></str-completing-textarea>`;
    }
    return html`<textarea id=${id} class="str-input" part="input" placeholder=${placeholder(field)} .value=${live(shown(this.value))}
      @input=${(e: Event) => this._changed((e.target as HTMLTextAreaElement).value)}
      @paste=${(e: ClipboardEvent) => paste?.(e)}
      @drop=${(e: DragEvent) => drop?.(e)}
      @dragover=${(e: DragEvent) => (drop ? e.preventDefault() : undefined)}></textarea>`;
  }

  /** A number's input: within the field's `minimum`, `maximum` and `step` */
  _number(field: PostField, id: string): TemplateResult {
    const { min, max, step } = numberLimits(field);
    return html`<input id=${id} class="str-input" part="input" type="number" placeholder=${placeholder(field)} min=${min ?? nothing} max=${max ?? nothing} step=${step ?? nothing} .value=${live(shown(this.value))} @change=${(
      e: Event
    ) => {
      const text = (e.target as HTMLInputElement).value.trim();
      const number = Number(text);
      this._changed(text === '' || !Number.isFinite(number) ? null : fitNumber(field, number));
    }} />`;
  }

  /** A list of an enum: a checkbox per option */
  _choices(field: PostField): TemplateResult {
    const picked = Array.isArray(this.value) ? (this.value as string[]) : [];
    const toggle = (value: string, on: boolean) =>
      this._changed(on ? [...picked, value] : picked.filter((v) => v !== value));
    return html`<div class="choices" part="input">${fieldOptions(field).map(
      (option) =>
        html`<label class="str-checkbox"><input type="checkbox" .checked=${live(picked.includes(option.value))} @change=${(
          e: Event
        ) =>
          toggle(
            option.value,
            (e.target as HTMLInputElement).checked
          )} />${optionLabel(option)}</label>`
    )}</div>`;
  }

  _view(field: PostField): TemplateResult {
    const plugin = field.uiPlugin ? getField(field.uiPlugin) : undefined;
    const tag = customTag(plugin?.viewTagName ?? plugin?.inputTagName);
    if (tag) {
      const name = unsafeStatic(tag);
      return staticHtml`<${name} .value=${this.value} .field=${field} .isPublic=${inPublicPost(this)}></${name}>`;
    }
    if (isAddressOnly(this.value))
      return html`<a class="value" href=${this.value} target="_blank" rel="noopener noreferrer nofollow">${this.value}</a>`;
    const text = (value: unknown) => fieldOptionLabel(field, shown(value));
    return html`<span class="value">${Array.isArray(this.value) ? this.value.map(text).join(', ') : text(this.value)}</span>`;
  }

  /** A post around it fixes the field: shown, not editable */
  _readonly(id: string): boolean {
    return this._posts().some((post) => post.readonlyFields?.includes(id));
  }

  /** Its label; none in view mode for a post's text or a plugin that shows its own */
  _label(field: PostField, view: boolean): TemplateResult | typeof nothing {
    const plugin = field.uiPlugin ? getField(field.uiPlugin) : undefined;
    // A venue in a role only writes a line there: its label says which one it is
    const isText =
      field.input?.linkOnly !== true &&
      field.mapTo.some((target) => target.target === 'content') &&
      !field.mapTo.every((target) => target.target === 'content' && target.path);
    if (view && (plugin?.viewWithoutLabel || isText)) return nothing;
    // A built-in checkbox carries its label beside the box
    if (!view && !plugin?.inputTagName && field.type === 'boolean' && field.uiPlugin !== 'textarea')
      return nothing;
    return html`<label class="str-label ${field.required && !view ? 'str-required' : ''}" part="label" for=${`input-${field.id}`}>${fieldLabel(field)}${view ? nothing : labelHint(field)}</label>`;
  }

  /** What an attached field shows under the text, e.g. the photos linked in it */
  _below({ tagName, field }: { tagName: string; field: PostField }, text: string) {
    const tag = customTag(tagName);
    if (!tag) return nothing;
    const name = unsafeStatic(tag);
    return staticHtml`<${name} exportparts="button" .text=${text} .field=${field} @str-text=${(
      e: CustomEvent<string>
    ) => this._changed(e.detail)}></${name}>`;
  }

  /** While composing: the toolbar of the fields attached to it, its input and its consent */
  _editing(field: PostField): TemplateResult {
    const at = this._at;
    const attached = at ? attachedFields(at, field).map((f) => f.id) : [];
    return html`${at ? fieldToolbar(toolbarActions(at, field)) : nothing}
      ${renderFieldFormatPicker(this, field.id)}
      ${this._input(field)}
      ${at && typeof this.value === 'string' ? belowText(at, field).map((below) => this._below(below, String(this.value))) : nothing}
      ${renderFieldConsentOf(this, field.id, attached)}`;
  }

  /**
   * Its error (what Publish refused, else what the input or check found, else once touched that
   * it's required) and its warnings
   */
  _messages(view: boolean) {
    const { errors, warnings } = this._issues();
    const field = this.field;
    const required =
      this._touched && field?.required && isEmptyValue(this.value)
        ? requiredFieldText(fieldLabel(field))
        : undefined;
    const error = this.error ?? (view ? undefined : (errors[0] ?? required));
    return html`${error ? html`<span class="str-message str-error" part="error" role="alert">${error}</span>` : nothing}
      ${
        warnings.length > 0 && !view
          ? html`<ul class="str-message str-warning" part="warning">${warnings.map((w) => html`<li>${w}</li>`)}</ul>`
          : nothing
      }`;
  }

  override render() {
    const field = this.field;
    if (!field) return nothing;
    const view = this.mode === 'view' || this._readonly(field.id);
    const description = fieldDescription(field);
    return html`<div class="str-field ${view ? 'view' : ''}">
      ${this._label(field, view)}
      ${description && !view ? html`<span class="str-hint" part="hint">${description}</span>` : nothing}
      ${view ? this._view(field) : this._editing(field)}
      ${this._messages(view)}
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-field-frame': StrFieldFrame;
  }
}
