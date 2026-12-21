/**
 * <str-dashboard-composer>: a page written as raw JSON (#458, #670, #696): a manifest whose body is
 * a json-render spec, checked while typing (`checkManifest`: the envelope, its parents, the spec
 * against the components registered on the page), with a live preview. `.manifest` or `src` (an
 * address) starts from one. Publish signs and publishes it (`relays`, default the user's) and fires
 * `str-post-published` (detail: the event); without `auto-publish` it fires `str-post-submit`
 * (detail `{ event, manifest }`) for the app to publish. `str-post-form-change` (detail
 * `{ manifest, issues }`) follows every check. `.resolve` gives the app's own manifests (parents
 * by id, e.g. its examples) before relays. Publishing records the versions of the components the
 * body uses above version 1 (`components`, ADR-0024: `recordComponentVersions`). A manifest opened
 * (`.manifest`, `src`) that records an older version of a component than the app's is warned about
 * (`unchangedOutdated`, Q32 on #698), with "Migrate" where a migration is registered; publishing
 * while those elements are unchanged asks first (`<str-confirm-dialog>`). A paste that replaces
 * the whole JSON text (the text was empty or all of it selected) opens what it pastes the same way
 * (Q33 on #698). Parts: `container`,
 * `input`, `error`, `button`, `primary`, `content`.
 */

import type { Envelope } from '@stufftr/manifest/envelope';
import { findJsonObject } from '@stufftr/manifest/formJson';
import type { ManifestIssue } from '@stufftr/manifest/loader';
import { onComponentsChange } from '@stufftr/plugins/components';
import { signedInPubkey } from '@stufftr/posts';
import { fetchManifestAt } from '@stufftr/render/byAddress';
import { checkManifest } from '@stufftr/render/checkManifest';
import { catalogVersions, type VersionOf } from '@stufftr/render/componentVersions';
import { loadParents } from '@stufftr/render/load';
import {
  migrateComponent,
  type OutdatedComponent,
  unchangedOutdated,
} from '@stufftr/render/outdatedComponents';
import { registeredCatalog } from '@stufftr/render/registry';
import type { HostState } from '@stufftr/render/runtime';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/confirm-dialog';
import { html, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { dashboardComposerStyles } from './dashboardComposerStyles';
import './dashboardElement';
import './specEditor';
import {
  type DashboardComposerMessages,
  DEFAULT_DASHBOARD_COMPOSER_MESSAGES,
} from './dashboardComposerMessages';
import { inlineTypesTemplate, inlineTypeToPublish } from './dashboardComposerParts';
import { outdatedTemplate, outdatedText } from './dashboardOutdated';
import '@stufftr/ui/web/split';
import { manifestEvent, manifestToPublish, publishManifest } from '@stufftr/render/publishManifest';
import { type ComposerLayout, followLayout } from './composerLayout';
import {
  editorLayout,
  type PhoneTab,
  phoneTabs,
  previewTemplate,
  switchTemplate,
} from './composerPanels';
import { issueLine } from './specEditorParts';

// The subpath `@stufftr/web/dashboard-composer` gives its texts too
export {
  type DashboardComposerMessages,
  DEFAULT_DASHBOARD_COMPOSER_MESSAGES,
} from './dashboardComposerMessages';

const EXAMPLE: Envelope = {
  $schema: 'stufftr:manifest@0.1.0',
  id: 'my-page',
  version: '1.0.0',
  metadata: { name: 'My page' },
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'page',
        elements: {
          page: {
            type: 'StrSplit',
            props: {},
            children: [],
            slots: { start: ['topic'], end: ['feed'] },
          },
          topic: {
            type: 'StrSelect',
            props: {
              label: 'Topic',
              value: { $bindState: '/topic' },
              options: [
                { value: 'music', label: 'Music' },
                { value: 'art', label: 'Art' },
              ],
            },
            children: [],
          },
          feed: {
            type: 'StrFeed',
            props: { kinds: [1], limit: 10, tags: { t: { $state: '/topic' } } },
            children: [],
          },
        },
        state: { topic: 'music' },
      },
    },
  ],
} as unknown as Envelope;

const textOf = (manifest: unknown): string => JSON.stringify(manifest, null, 2);

/** How long typing pauses before the text is checked and previewed (ms) */
const CHECK_DELAY = 300;

interface Checked {
  /** The manifest written, when it can be drawn */
  manifest?: unknown;
  /** The merged parents of its `extends` */
  parent?: Envelope;
  issues: ManifestIssue[];
  /** The text isn't JSON: the parser's message */
  problem?: string;
  /** Components changed since it was opened, whose elements are as opened (Q32 on #698) */
  outdated?: OutdatedComponent[];
  /** The text's JSON, as found */
  found?: unknown;
}

/** The registered contracts' versions */
const versions = (): VersionOf => catalogVersions(registeredCatalog());

/** The text's manifest and what's wrong with it; prose around the JSON is ignored */
async function check(
  text: string,
  relays?: string[],
  known?: (ref: string) => Promise<Envelope | undefined>,
  opened?: unknown
): Promise<Checked> {
  const found = findJsonObject(text);
  if (!found.success) return { issues: [], problem: found.error.message };
  const outdated = opened === undefined ? [] : unchangedOutdated(opened, found.data, versions());
  const resolve = async (ref: string) =>
    (await known?.(ref)) ?? (await fetchManifestAt(ref, relays));
  const [loaded, parent] = await Promise.all([
    checkManifest(found.data, { resolve }),
    loadParents(found.data, resolve).catch(() => undefined),
  ]);
  return {
    ...(loaded.spec ? { manifest: found.data } : {}),
    ...(parent ? { parent } : {}),
    issues: loaded.issues,
    outdated,
    found: found.data,
  };
}

@customElement('str-dashboard-composer')
export class StrDashboardComposer extends StrElement {
  static override styles = [...strStyles, dashboardComposerStyles];

  /** Starts from this manifest */
  @property({ type: Object }) manifest?: unknown;
  /** Starts from a published one (`30078:…`, `naddr1…`) */
  @property() src = '';
  @property({ type: Boolean, attribute: 'auto-publish' }) autoPublish = false;
  @property() pubkey?: string;
  @property({ type: Array }) relays?: string[];
  @property({ attribute: false }) messages?: Partial<DashboardComposerMessages>;
  /**
   * The app's manifests by reference (an id or an address), before relays: parents of `extends`
   * the app has itself, e.g. its examples
   */
  @property({ attribute: false }) resolve?: (ref: string) => Promise<Envelope | undefined>;

  @state() _text = textOf(EXAMPLE);
  @state() _checked: Checked = { issues: [] };
  @state() _busy = false;
  /** The page edited element by element, or as JSON */
  @state() _view: 'elements' | 'json' = 'elements';
  /** By the composer's width (UI finding 6 on #691) */
  @state() _layout: ComposerLayout = 'wide';
  /** On a phone: the panel shown */
  @state() _tab: PhoneTab = 'tree';
  _unfollow?: () => void;
  /** How the preview draws it */
  @state() _mode: NonNullable<HostState['mode']> = 'view';
  @state() _notice?: { text: string; tone: 'success' | 'error' };
  /** Asking before publishing components that changed since it was written */
  @state() _confirming = false;
  /** The manifest as opened (`.manifest`, `src`, the example): what changes are measured from */
  _opened: unknown = EXAMPLE;
  /** A paste replacing the whole text is under way: the input it makes opens a manifest (Q33) */
  _pastingWhole = false;
  _timer?: ReturnType<typeof setTimeout>;
  _checks = 0;
  _stop?: () => void;

  get _m(): DashboardComposerMessages {
    return { ...DEFAULT_DASHBOARD_COMPOSER_MESSAGES, ...this.messages };
  }

  /** The current check: resolves when the text written last has been checked */
  checked: Promise<void> = Promise.resolve();

  override connectedCallback(): void {
    super.connectedCallback();
    this._stop = onComponentsChange(() => this._check());
    this._unfollow = followLayout(this, (layout) => {
      this._layout = layout;
    });
    this._check();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this._timer);
    this._stop?.();
    this._unfollow?.();
  }

  override willUpdate(changed: PropertyValues): void {
    if (changed.has('manifest') && this.manifest !== undefined) this._openText(this.manifest);
    if (changed.has('src') && this.src) void this._open(this.src);
  }

  async _open(src: string): Promise<void> {
    const found = await fetchManifestAt(src, this.relays).catch(() => undefined);
    if (src !== this.src) return;
    if (found) this._openText(found);
    else this._notice = { text: this._m.notFound, tone: 'error' };
  }

  /** Opens a manifest: the text from which the author's changes are measured */
  _openText(manifest: unknown): void {
    const text = textOf(manifest);
    this._opened = JSON.parse(text);
    this._setText(text);
  }

  /** Applies a component's registered migration to the text (the author's "Migrate") */
  _migrate(outdated: OutdatedComponent): void {
    const migrated = migrateComponent(this._checked.found, outdated);
    if (migrated.success) this._setText(textOf(migrated.data));
    else this._notice = { text: this._m.migrateFailed(migrated.error.message), tone: 'error' };
  }

  _setText(text: string): void {
    this._text = text;
    this._notice = undefined;
    this._check();
  }

  /** Before a paste: whether it replaces the whole text (empty, or all of it selected) */
  _onPaste(e: ClipboardEvent): void {
    const area = e.target as HTMLTextAreaElement;
    this._pastingWhole = area.selectionStart === 0 && area.selectionEnd === area.value.length;
  }

  _onInput(e: InputEvent): void {
    this._text = (e.target as HTMLTextAreaElement).value;
    // A paste over the whole text counts as opening what was pasted (Q33 on #698)
    if (this._pastingWhole && e.inputType === 'insertFromPaste') {
      const found = findJsonObject(this._text);
      this._opened = found.success ? found.data : undefined;
    }
    this._pastingWhole = false;
    this._notice = undefined;
    clearTimeout(this._timer);
    this._timer = setTimeout(() => this._check(), CHECK_DELAY);
  }

  _check(): void {
    clearTimeout(this._timer);
    const run = ++this._checks;
    this.checked = check(this._text, this.relays, this.resolve, this._opened).then((checked) => {
      if (run !== this._checks) return;
      this._checked = checked;
      this._emit('str-post-form-change', { manifest: checked.manifest, issues: checked.issues });
    });
  }

  _emit(name: string, detail: unknown): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  /**
   * Publishes the text; while components that changed since it was written are unchanged in it,
   * asks first (`confirmed`: the author chose to stamp the current versions)
   */
  async _publish(confirmed = false): Promise<void> {
    const checked = this._checked.manifest;
    if (checked === undefined || this._busy) return;
    if (!confirmed && (this._checked.outdated?.length ?? 0) > 0) {
      this._confirming = true;
      return;
    }
    this._confirming = false;
    const manifest = checked as Envelope;
    this._busy = true;
    this._notice = undefined;
    try {
      const pubkey = await signedInPubkey(this.pubkey, this.autoPublish);
      if (!pubkey) throw new Error(this._m.signIn);
      // One path for publishing a manifest (#560): versions recorded, its 30078 event
      if (!this.autoPublish) {
        const event = manifestEvent(manifest, pubkey, versions());
        return this._emit('str-post-submit', {
          event,
          manifest: manifestToPublish(manifest, versions()),
        });
      }
      const sent = await publishManifest(manifest, {
        ...(this.relays ? { relays: this.relays } : {}),
        versionOf: versions(),
      });
      if (!sent.success) throw new Error(this._m.failed);
      this._notice = { text: this._m.published, tone: 'success' };
      this._emit('str-post-published', sent.data.event);
    } catch (error) {
      const text = error instanceof Error ? error.message : this._m.failed;
      this._notice = { text, tone: 'error' };
      this._emit('str-post-error', { message: text });
    } finally {
      this._busy = false;
    }
  }

  /**
   * Publishes a post type placed inline as its own manifest, then the page names it (#701); the
   * app publishes it when not `auto-publish` (`str-post-submit`)
   */
  async _publishPart(part: string, name: string): Promise<void> {
    const checked = this._checked.manifest;
    if (checked === undefined || this._busy) return;
    this._busy = true;
    this._notice = undefined;
    try {
      const pubkey = await signedInPubkey(this.pubkey, this.autoPublish);
      if (!pubkey) throw new Error(this._m.signIn);
      const built = inlineTypeToPublish(checked as Envelope, part, pubkey);
      if (!built) return;
      if (this.autoPublish) {
        const sent = await publishManifest(built.manifest, {
          ...(this.relays ? { relays: this.relays } : {}),
        });
        if (!sent.success) throw new Error(this._m.failed);
        this._emit('str-post-published', sent.data.event);
      } else {
        this._emit('str-post-submit', { event: built.event, manifest: built.manifest });
      }
      this._setText(textOf(built.page));
      this._notice = { text: this._m.partPublished(name), tone: 'success' };
    } catch (error) {
      const text = error instanceof Error ? error.message : this._m.failed;
      this._notice = { text, tone: 'error' };
      this._emit('str-post-error', { message: text });
    } finally {
      this._busy = false;
    }
  }

  _renderIssues(m: DashboardComposerMessages) {
    const { issues, problem } = this._checked;
    if (problem) {
      return html`<p class="str-message str-error" part="error">${m.notJson(problem)}</p>`;
    }
    if (issues.length === 0) return html`<p class="str-hint">${m.noIssues}</p>`;
    const tone = issues.some((i) => i.severity === 'fatal') ? 'str-error' : 'str-warning';
    return html`<div class="str-message ${tone}" part="error">
      <strong>${m.issues(issues.length)}</strong>
      <ul>
        ${issues.map((issue) => issueLine(issue, m.issue))}
      </ul>
    </div>`;
  }

  _format(): void {
    const found = findJsonObject(this._text);
    if (found.success) this._setText(textOf(found.data));
  }

  _elements(m: DashboardComposerMessages) {
    const { manifest, parent, issues } = this._checked;
    if (manifest === undefined) return this._renderIssues(m);
    return html`<str-spec-editor
      exportparts="container: editor, button, input, error"
      .manifest=${manifest as Envelope}
      .parent=${parent}
      .issues=${issues}
      .issueText=${m.issue}
      layout=${editorLayout(this._layout, this._tab)}
      @str-select=${(e: CustomEvent<{ selected: string }>) => {
        if (this._layout === 'phone' && e.detail.selected) this._tab = 'element';
      }}
      @str-spec-change=${(e: CustomEvent<{ manifest: unknown }>) => this._setText(textOf(e.detail.manifest))}
    ></str-spec-editor>`;
  }

  /** The Elements/JSON switch and the editor or the JSON, with publishing */
  _edit(
    m: DashboardComposerMessages,
    manifest: unknown,
    views: Record<'elements' | 'json', string>
  ) {
    return html`<div class="edit">
      <div class="toolbar">
        ${switchTemplate(['elements', 'json'] as const, this._view, views, (view) => {
          this._view = view;
        })}
      </div>
      ${this._view === 'elements' ? this._elements(m) : nothing}
      <div class="str-field" ?hidden=${this._view !== 'json'}>
        <label class="str-label" for="json">${m.json}</label>
        <textarea
          id="json"
          class="str-input"
          part="input"
          spellcheck="false"
          autocomplete="off"
          aria-describedby="hint issues"
          .value=${this._text}
          @paste=${this._onPaste}
          @input=${this._onInput}
        ></textarea>
        <span class="str-hint" id="hint">${m.hint}</span>
        <div id="issues" role="status">${this._renderIssues(m)}</div>
        ${
          this._notice
            ? html`<p class="str-message str-${this._notice.tone}" role="alert">${this._notice.text}</p>`
            : nothing
        }
        <div class="actions">
          <button
            type="button"
            class="str-button str-filled"
            part="button primary"
            ?disabled=${manifest === undefined || this._busy}
            @click=${() => this._publish()}
          >${this._busy ? m.publishing : m.publish}</button>
          <button type="button" class="str-button str-text" part="button" @click=${this._format}>
            ${m.format}
          </button>
        </div>
        ${inlineTypesTemplate(manifest as Envelope | undefined, m, this._busy, (part, name) => {
          void this._publishPart(part, name);
        })}
      </div>
      </div>
`;
  }

  override render() {
    const m = this._m;
    const { manifest } = this._checked;
    const views = { elements: m.elements, json: m.json };
    const phone = this._layout === 'phone';
    const editing = !phone || this._tab !== 'preview';
    const edit = this._edit(m, manifest, views);
    const preview = previewTemplate(m, manifest, this._mode, this.relays, (mode) => {
      this._mode = mode;
    });
    return html`<div class="composer ${phone ? 'phone' : ''}" part="container">
      ${outdatedTemplate(this._checked.outdated ?? [], m, (o) => this._migrate(o))}
      ${
        phone
          ? html`${phoneTabs(this._view, this._tab, m, (tab) => {
              this._tab = tab;
            })}
            ${editing ? edit : preview}`
          : html`<str-split class="panels" start-size="55%" start-min="18rem" end-min="14rem">
              <div slot="start">${edit}</div>
              <div slot="end">${preview}</div>
            </str-split>`
      }
    </div>
    <str-confirm-dialog
      .open=${this._confirming}
      heading=${m.outdatedHeading}
      message=${outdatedText(this._checked.outdated ?? [], m)}
      confirm-label=${m.publishAnyway}
      @str-confirm=${() => void this._publish(true)}
      @str-cancel=${() => {
        this._confirming = false;
      }}
    ></str-confirm-dialog>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-dashboard-composer': StrDashboardComposer;
  }
}
