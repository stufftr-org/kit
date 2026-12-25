/**
 * <str-wiki-slug> (`StrWikiSlug`, Q20 on #698): a new wiki page's slug, placed in its post type's
 * spec, shown while composing only. It says whether the d-tag the post's templates give is free;
 * when another entity has it, it offers details from the post's other fields (a profile handle, a
 * genre; the first free one is taken until the user picks) and an input, and the detail goes into
 * the name part of the title and the d-tag: the `StrPost` around it gets that `dTag`. The post type
 * and the values come from the `<str-render>` drawing it. Publishing asks the same again: the
 * wiki's kind publisher refuses a new page whose d-tag is taken (`wikiPageCheck`, Q23).
 * Parts: `chip`, `input`, `button`.
 */

import { debounced } from '@stufftr/core/helpers/debounced';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { getField } from '@stufftr/plugins/fields';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { type DrawingRender, drawingRender, postValuesOf } from '@stufftr/web/posts-around';
import { nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import {
  distinguishingFieldLabels,
  distinguishingSuggestions,
  entityDTagFor,
  entityTitleFor,
  nameFieldId,
} from '../disambiguation';
import { checkEntitySlug } from '../fetch';
import { DEFAULT_WIKI_RELAYS } from '../nip54';
import { drawnMode, postsAround } from './wikiPostContext';
import { renderSlugCheck, type SlugStatus } from './wikiSlugCheck';
import { DEFAULT_WIKI_SLUG_MESSAGES, type WikiSlugMessages } from './wikiSlugMessages';
import { wikiSlugStyles } from './wikiSlugStyles';

/** How long the values rest before the slug is checked */
const CHECK_DELAY_MS = 400;

@customElement('str-wiki-slug')
export class StrWikiSlug extends StrElement {
  static override styles = [...strStyles, wikiSlugStyles];

  /** Relays to look for other entities on */
  @property({ type: Array }) relays?: string[];
  /** Overrides for the user-facing text (e.g. translations) */
  @property({ attribute: false }) messages?: Partial<WikiSlugMessages>;

  @state() _status: SlugStatus = 'idle';
  @state() _qualifier = '';
  /** The user chose the detail: no longer picked for them */
  _chosen = false;
  /** The name the qualifier was found for */
  _named?: string;
  _render?: DrawingRender;
  _checkSoon = debounced(
    (post: NostrPostManifest, check: number) => void this._check(post, check),
    CHECK_DELAY_MS
  );
  _checks = 0;
  /** The values last checked, to check again only when they change */
  _checked?: string;

  get _m(): WikiSlugMessages {
    return { ...DEFAULT_WIKI_SLUG_MESSAGES, ...this.messages };
  }

  _onState = (): void => this._schedule();

  override connectedCallback(): void {
    super.connectedCallback();
    this._render = drawingRender(this);
    this._render?.addEventListener('str-state-change', this._onState);
    this._schedule();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._render?.removeEventListener('str-state-change', this._onState);
    this._checkSoon.cancel();
  }

  get _composing(): boolean {
    return !!this._render?.post && drawnMode(this._render) === 'compose';
  }

  get _values(): Record<string, unknown> {
    return postValuesOf(this._render);
  }

  /** Details from the post's other fields that could tell this entity apart */
  _suggestions(): string[] {
    const post = this._render?.post;
    if (!post) return [];
    return distinguishingSuggestions(post, this._values, (field, value) =>
      getField(field.uiPlugin)?.qualifiers?.(value, field)
    );
  }

  /** The d-tag published: the templates' with the detail */
  _dTag(qualifier = this._qualifier): string | undefined {
    const post = this._render?.post;
    return post ? entityDTagFor(post, this._values, qualifier.trim()) : undefined;
  }

  /**
   * The `StrPost` around gets the qualified d-tag and title (the detail in the name part); without
   * a detail, its templates'
   */
  _setPostDTag(): void {
    const post = postsAround(this)[0];
    if (!post) return;
    const type = this._render?.post;
    // Without a name there is nothing to tell apart: the templates' until there is one
    const nameId = type ? nameFieldId(type) : undefined;
    const named = nameId === undefined || String(this._values[nameId] ?? '').trim() !== '';
    const qualifier = named ? this._qualifier.trim() : '';
    post.dTag = qualifier ? this._dTag() : undefined;
    post.eventTitle = qualifier && type ? entityTitleFor(type, this._values, qualifier) : undefined;
  }

  /** Checks again (debounced) whether the slug is taken */
  _schedule(force = false): void {
    const key = JSON.stringify([this._values, this._qualifier]);
    if (!force && key === this._checked) return;
    this._checked = key;
    this._checkSoon.cancel();
    // A qualifier found for another name goes with it; one the user chose stays (#705 review)
    const type = this._render?.post;
    const nameId = type ? nameFieldId(type) : undefined;
    const name = nameId ? String(this._values[nameId] ?? '').trim() : '';
    if (!this._chosen && name !== this._named) this._qualifier = '';
    this._named = name;
    // The values changed: the post's d-tag and title follow now, not after the check (#705 review)
    this._setPostDTag();
    const check = ++this._checks;
    const post = this._render?.post;
    if (!this._composing || !post || !this._dTag('')) {
      this._status = 'idle';
      return;
    }
    this._status = 'checking';
    this._checkSoon(post, check);
  }

  async _check(post: NostrPostManifest, check: number): Promise<void> {
    const chosen = this._chosen;
    const result = await checkEntitySlug(post, this._values, {
      // Until the user picks one: the name alone first, then the suggestions
      qualifier: chosen ? this._qualifier.trim() : '',
      candidates: chosen ? [] : this._suggestions(),
      relays: this.relays ?? DEFAULT_WIKI_RELAYS,
    }).catch(() => ({
      status: 'unknown' as const,
      qualifier: chosen ? this._qualifier : '',
    }));
    if (check !== this._checks) return;
    this._qualifier = result.qualifier;
    this._status = result.status;
    this._setPostDTag();
  }

  _pick(qualifier: string): void {
    this._qualifier = qualifier;
    this._chosen = true;
    this._setPostDTag();
    this._schedule();
  }

  override render() {
    const post = this._render?.post;
    if (!this._composing || !post) return nothing;
    return renderSlugCheck({
      status: this._status,
      dTag: this._dTag() ?? '',
      qualifier: this._qualifier,
      suggestions: this._suggestions(),
      placeholder: this._m.distinguishPlaceholder(distinguishingFieldLabels(post)),
      messages: this._m,
      onQualifier: (qualifier) => this._pick(qualifier),
      onCheckAgain: () => this._schedule(true),
    });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-wiki-slug': StrWikiSlug;
  }
}
