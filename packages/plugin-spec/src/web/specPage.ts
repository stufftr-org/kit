/**
 * <str-spec-page>: a manifest's page as it is drawn, with a box over each element (#947), for
 * `<str-spec-editor>`. The page itself is inert, so a press picks an element and does nothing
 * else: pointing shows the element's outline and name, a click picks it (`str-select`, as the
 * tree fires it), and a click on a text of the picked one, or Enter, lets it be typed where it
 * stands (`str-page-text`: `{ id, name, value }`). Keys: ↓ ↑ the next and previous element, → the
 * first one in it, ← the one that holds it, Esc none. Part: `container`.
 */

import type { Envelope, Spec } from '@stufftr/manifest/envelope';
import { inlineParts } from '@stufftr/manifest/postTypePart';
import type { BuiltCatalog } from '@stufftr/render/catalog';
import { type LoadedRender, loadForRender } from '@stufftr/render/load';
import { controlKind } from '@stufftr/render/propControls';
import { registeredCatalog } from '@stufftr/render/registry';
import { placedIn, placeOf } from '@stufftr/render/specEdit';
import { sameValue } from '@stufftr/render/specInherit';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { pageHost, type StrRender } from '@stufftr/web/render';
import { html, nothing } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import {
  boxesOf,
  type DrawnElement,
  drawnElements,
  type PageBox,
  type PageText,
  pageTexts,
} from './pageBoxes';
import { DEFAULT_SPEC_EDITOR_MESSAGES, type SpecEditorMessages } from './specEditorMessages';
import { specPageStyles } from './specPageStyles';

/**
 * What the drawn page says of itself without a press. It stops here: the post around the editor
 * would read a field's value or problem as its own, write it and draw the page again, without end
 */
const OF_THE_PAGE = [
  'str-state-change',
  'str-value-changed',
  'str-field-issues',
  'str-post-status',
  'str-select',
] as const;

/** `detail` of `str-page-text` */
export interface PageTextDetail {
  id: string;
  name: string;
  value: string;
}

/** A prop's value that json-render reads from somewhere: the state, a list's entry, … */
const isRead = (value: unknown): boolean =>
  typeof value === 'object' &&
  value !== null &&
  Object.keys(value).some((key) => key.startsWith('$') && !key.startsWith('$bind'));

@customElement('str-spec-page')
export class StrSpecPage extends StrElement {
  static override styles = [...strStyles, specPageStyles];

  /** The manifest to draw, its parents merged */
  @property({ attribute: false }) manifest?: Envelope;
  /** Its spec */
  @property({ attribute: false }) spec?: Spec;
  @property() selected = '';
  @property({ attribute: false }) catalog: () => BuiltCatalog = registeredCatalog;
  @property({ attribute: false }) messages: Partial<SpecEditorMessages> = {};

  @state() _loaded?: LoadedRender;
  @state() _failed = false;
  @state() _boxes: readonly PageBox[] = [];
  /** The text being typed where it stands */
  @state() _typing?: PageText & { id: string };
  @query('.stage') _stage?: HTMLElement;
  @query('str-render') _render?: StrRender;

  /** The forms written inline in the page */
  _postTypes: Record<string, Envelope> = {};
  _drawn: readonly DrawnElement[] = [];
  _loads = 0;
  _frame = 0;
  /** What is drawn changed its size: everything may stand elsewhere */
  _sizes?: ResizeObserver;
  /** Elements were drawn or went */
  _changes?: MutationObserver;

  get _m(): SpecEditorMessages {
    return { ...DEFAULT_SPEC_EDITOR_MESSAGES, ...this.messages };
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (typeof ResizeObserver !== 'undefined')
      this._sizes = new ResizeObserver(() => this._measureSoon());
    this._changes = new MutationObserver(() => this._measureSoon());
    this._measureSoon();
  }

  override disconnectedCallback(): void {
    this._sizes?.disconnect();
    this._changes?.disconnect();
    cancelAnimationFrame(this._frame);
    this._frame = 0;
    super.disconnectedCallback();
  }

  override firstUpdated(): void {
    // On the root, which the page's own events (`str-select`, fired from the element) don't pass
    for (const type of OF_THE_PAGE)
      this.renderRoot.addEventListener(type, (event) => event.stopPropagation());
  }

  override willUpdate(changed: Map<string, unknown>): void {
    // The field makes the manifest anew each time it draws: an equal one is no change
    if (changed.has('manifest') && !sameValue(changed.get('manifest'), this.manifest))
      void this._load();
  }

  override updated(changed: Map<string, unknown>): void {
    // Picked: in view, above the form where that covers the page
    if (changed.has('selected') && this.selected)
      this.renderRoot
        .querySelector('.box.first[aria-pressed="true"]')
        ?.scrollIntoView?.({ block: 'nearest' });
    const root = this._render?.shadowRoot;
    if (changed.has('_loaded') && root) {
      this._changes?.observe(root, { childList: true, subtree: true });
      this._measureSoon();
    }
    if (changed.has('_typing') && this._typing)
      this.renderRoot.querySelector<HTMLTextAreaElement>('.typed')?.select();
  }

  /** Loads the manifest to draw; the last one stays while it loads, or when it can't be drawn */
  async _load(): Promise<void> {
    const load = ++this._loads;
    const { extends: _merged, ...manifest } = this.manifest ?? {};
    const loaded = await loadForRender(manifest, { catalog: this.catalog }).catch(() => undefined);
    if (load !== this._loads) return;
    this._failed = !loaded?.spec;
    if (!loaded?.spec) return;
    this._postTypes = loaded.merged ? inlineParts(loaded.merged) : {};
    this._loaded = loaded;
  }

  _measureSoon(): void {
    if (this._frame) return;
    this._frame = requestAnimationFrame(() => {
      this._frame = 0;
      this._measure();
    });
  }

  /** Lays the boxes where the elements stand now, and watches those drawn since */
  _measure(): void {
    const { _stage: stage, _render: render, spec } = this;
    if (!stage || !render || !spec) return;
    this._drawn = drawnElements(render, spec).filter(({ id }) => spec.elements[id]);
    this._sizes?.observe(stage);
    for (const { element } of this._drawn) this._sizes?.observe(element);
    const boxes = boxesOf(stage, this._drawn);
    if (JSON.stringify(boxes) !== JSON.stringify(this._boxes)) this._boxes = boxes;
  }

  _pick(id: string): void {
    this.dispatchEvent(
      new CustomEvent('str-select', { detail: { selected: id }, bubbles: true, composed: true })
    );
  }

  /** The props of an element that are plain texts by its contract */
  _texts(id: string): Record<string, string> {
    const element = this.spec?.elements[id];
    const { properties = {} } = this.catalog().entries.get(element?.type ?? '')?.props ?? {};
    return Object.fromEntries(
      Object.entries(element?.props ?? {}).filter(
        (prop): prop is [string, string] =>
          typeof prop[1] === 'string' &&
          controlKind((properties[prop[0]] ?? {}) as Record<string, unknown>, prop[1]) === 'text'
      )
    );
  }

  /** Lets a text of the element be typed: the one at the point, else its first */
  _type(id: string, point?: { x: number; y: number }): void {
    const stage = this._stage;
    if (!stage) return;
    const texts = this._texts(id);
    const found = this._drawn
      .filter((drawn) => drawn.id === id)
      .flatMap((drawn) => pageTexts(stage, drawn, this._drawn, texts, point));
    const typed = found.find((text) => text.isThere) ?? found[0];
    this._typing = typed && { id, ...typed };
  }

  _press(e: MouseEvent, id: string): void {
    if (id !== this.selected) this._pick(id);
    // `detail` 0: pressed with the keyboard, which has no point
    else this._type(id, e.detail > 0 ? { x: e.clientX, y: e.clientY } : undefined);
  }

  /** The text typed is written, or left as it was; the element's box has the focus again */
  _typed(value?: string): void {
    const typing = this._typing;
    if (!typing) return;
    this._typing = undefined;
    if (value !== undefined && value !== typing.value)
      this.dispatchEvent(
        new CustomEvent<PageTextDetail>('str-page-text', {
          detail: { id: typing.id, name: typing.name, value },
        })
      );
  }

  _typedKey(e: KeyboardEvent): void {
    // The page's own keys, not those of a dialog around the editor
    e.stopPropagation();
    if (e.key !== 'Escape' && (e.key !== 'Enter' || e.shiftKey || e.isComposing)) return;
    e.preventDefault();
    const id = this._typing?.id;
    this._typed(e.key === 'Enter' ? (e.target as HTMLTextAreaElement).value : undefined);
    if (id !== undefined) this._focus(id);
  }

  _focus(id: string): void {
    const index = this._boxes.findIndex((box) => box.id === id);
    this.renderRoot.querySelectorAll<HTMLButtonElement>('.box')[index]?.focus();
  }

  /** The element a key goes to from `id`; '' none is picked */
  _next(key: string, index: number, id: string): string | undefined {
    const spec = this.spec;
    const has = (other: string) => this._boxes.some((box) => box.id === other);
    const other = (boxes: readonly PageBox[]) => boxes.find((box) => box.id !== id)?.id;
    if (key === 'Escape') return this.selected ? '' : undefined;
    if (key === 'ArrowDown') return other(this._boxes.slice(index));
    if (key === 'ArrowUp') return other(this._boxes.slice(0, index).reverse());
    if (!spec) return undefined;
    if (key === 'ArrowLeft') return placeOf(spec, id)?.parent;
    const element = spec.elements[id];
    return key === 'ArrowRight' && element ? placedIn(element).find(has) : undefined;
  }

  _key(e: KeyboardEvent, index: number, id: string): void {
    const next = this._next(e.key, index, id);
    if (next === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    if (next) this._focus(next);
    this._pick(next);
  }

  /** The element's name, and what an edit of it also changes */
  _name(id: string, count: number): string {
    const m = this._m;
    const element = this.spec?.elements[id];
    return [
      m.element(id, element?.type ?? ''),
      ...(count > 1 ? [m.shownTimes(count)] : []),
      ...(Object.values(element?.props ?? {}).some(isRead) ? [m.fromValue] : []),
    ].join(' · ');
  }

  _box(box: PageBox, index: number) {
    const { selected, _boxes: boxes } = this;
    const { id, x, y, width, height } = box;
    const isSelected = id === selected;
    const isFirst = boxes.findIndex((other) => other.id === id) === index;
    const name = this._name(id, boxes.filter((other) => other.id === id).length);
    // One stop for Tab: the picked element, else the first; the arrows go on from there
    const start = boxes.some((other) => other.id === selected)
      ? isSelected && isFirst
      : index === 0;
    return html`<button
      type="button"
      class="box ${isFirst ? 'first' : ''}"
      tabindex=${start ? 0 : -1}
      aria-label=${name}
      aria-pressed=${isSelected}
      style="left:${x}px;top:${y}px;width:${width}px;height:${height}px"
      @click=${(e: MouseEvent) => this._press(e, id)}
      @keydown=${(e: KeyboardEvent) => this._key(e, index, id)}
    ><span class="name" aria-hidden="true">${name}</span></button>`;
  }

  _field({ name, value, rect, font }: PageText) {
    return html`<textarea
      class="typed"
      rows="1"
      aria-label=${this._m.typeText(name)}
      style="left:${rect.x}px;top:${rect.y}px;min-width:${rect.width}px;min-height:${rect.height}px;font:${font}"
      .value=${value}
      @keydown=${(e: KeyboardEvent) => this._typedKey(e)}
      @blur=${(e: Event) => this._typed((e.target as HTMLTextAreaElement).value)}
    ></textarea>`;
  }

  override render() {
    const m = this._m;
    const loaded = this._loaded;
    if (!loaded?.spec) return this._failed ? html`<p class="str-hint">${m.cantDraw}</p>` : nothing;
    // A post type is its form; a page is what its readers see
    const isPost = loaded.spec.elements[loaded.spec.root]?.type === 'StrPost';
    return html`<p class="str-hint">${m.pageHint}</p>
      <div class="stage" part="container">
        <div inert>
          <str-render
            .spec=${loaded.spec}
            .post=${loaded.post}
            .postTypes=${this._postTypes}
            .host=${pageHost({ mode: isPost ? 'compose' : 'view', embedded: true })}
            .manifestRelays=${false}
          ></str-render>
        </div>
        <div role="group" aria-label=${m.page}>
          ${this._boxes.map((box, index) => this._box(box, index))}
        </div>
        ${this._typing ? this._field(this._typing) : nothing}
      </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-spec-page': StrSpecPage;
  }
}
