/**
 * <str-link>: one link, shown as its rule says (`viewLink`): a player (<str-embed>), the site's own
 * button (its colours), a QR code (<str-qr>) or a plain link; with a ⋯ menu next to it: QR code
 * (full screen), Copy link, Share (the system's share sheet, where there is one) and Open. With
 * `card`, a card of one shape: icon, name, a line under it (the entry's description, else the
 * link), then the link. Accepts `.entry` (a link with a label, icon, description) or `.url`,
 * `.field` (its rules, `input?.showUrl`) or `.rules`. `hide-menu` leaves the menu out.
 * Parts: `card`, `link`, `button`, `menu`.
 */

import { isWebUrl } from '@stufftr/core/helpers/url';
import '@stufftr/plugin-qr/web';
import type { PostField } from '@stufftr/plugins/types';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { copyText } from '@stufftr/ui/web/copy';
import '@stufftr/ui/web/dialog';
import type { StrDialog } from '@stufftr/ui/web/dialog';
import '@stufftr/ui/web/menu-button';
import { html, nothing } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { styleMap } from 'lit/directives/style-map.js';
import type { LinkEntry } from '../core';
import { type LinkRule, type LinkView, viewLink } from '../rules';
import { linkRules, linkText, showsUrl } from '../settings';
import './embed';
import { DEFAULT_LINKS_MESSAGES, type LinksMessages } from './linksMessages';
import { linksStyles } from './linksStyles';

/** An entry's or rule's icon, else a link's */
const iconOf = (entry: LinkEntry, view: LinkView): string =>
  entry.icon ?? view.rule?.icon ?? (view.format === 'qr' ? '▦' : '🔗');

@customElement('str-link')
export class StrLink extends StrElement {
  static override styles = [...strStyles, linksStyles];

  @property() url = '';
  @property({ attribute: false }) entry?: LinkEntry;
  @property({ attribute: false }) field?: PostField;
  /** The rules (default: the field's, the app's and the built-in ones) */
  @property({ attribute: false }) rules?: LinkRule[];
  /** A card of one shape (icon, name, a line under it, the link) */
  @property({ type: Boolean, reflect: true }) card = false;
  @property({ type: Boolean, attribute: 'hide-menu' }) hideMenu = false;
  @property({ attribute: false }) messages: Partial<LinksMessages> = {};

  @state() _copied = false;
  @query('str-dialog') _qrDialog?: StrDialog;

  get _m(): LinksMessages {
    return { ...DEFAULT_LINKS_MESSAGES, ...this.messages };
  }

  get _entry(): LinkEntry {
    return this.entry ?? { url: this.url };
  }

  async _copy(url: string): Promise<void> {
    this._copied = await copyText(url);
    setTimeout(() => {
      this._copied = false;
    }, 1500);
  }

  _menu(view: LinkView, name: string) {
    if (this.hideMenu) return nothing;
    const m = this._m;
    const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
    const web = isWebUrl(view.url);
    return html`<str-menu-button .label=${m.more} exportparts="button, menu">
        ${
          view.format === 'qr'
            ? nothing
            : html`<button type="button" class="str-menu-item" role="menuitem" @click=${() => this._qrDialog?.showModal()}>
                ▦ ${m.qrCode}
              </button>`
        }
        <button type="button" class="str-menu-item" role="menuitem" @click=${() => void this._copy(view.url)}>
          ⧉ ${this._copied ? m.copied : m.copy}
        </button>
        ${
          canShare
            ? html`<button
                type="button"
                class="str-menu-item"
                role="menuitem"
                @click=${() => void navigator.share({ title: name, url: view.url }).catch(() => undefined)}
              >
                ⇪ ${m.share}
              </button>`
            : nothing
        }
        <a
          class="str-menu-item"
          role="menuitem"
          href=${view.url}
          target=${web ? '_blank' : nothing}
          rel="noopener noreferrer"
          >↗ ${m.open}</a
        >
      </str-menu-button>
      <str-dialog heading=${name} backdrop-close>
        <str-qr .text=${view.url}></str-qr>
      </str-dialog>`;
  }

  _body(entry: LinkEntry, view: LinkView, name: string, rules: LinkRule[]) {
    const icon = iconOf(entry, view);
    switch (view.format) {
      case 'embed':
        return html`<str-embed
          .url=${view.url}
          .rules=${rules}
          .showUrl=${showsUrl(this.field)}
          .messages=${this.messages}
        ></str-embed>`;
      case 'qr':
        return html`<str-qr .text=${view.url}></str-qr>`;
      case 'button': {
        const brand = view.rule?.brand;
        return html`<a
          class="str-button link-button ${brand ? 'brand' : 'str-filled'}"
          part="link"
          style=${brand ? styleMap({ '--str-brand-background': brand.background, '--str-brand-color': brand.color }) : nothing}
          href=${view.url}
          target="_blank"
          rel="noopener noreferrer"
        >
          <span aria-hidden="true">${icon}</span> ${name} ↗
        </a>`;
      }
      default:
        return html`<a class="link" part="link" href=${view.url} target="_blank" rel="noopener noreferrer">
          ${entry.icon ? html`<span aria-hidden="true">${entry.icon}</span> ` : nothing}${entry.label ?? linkText(view.url)}
          ↗
        </a>`;
    }
  }

  override render() {
    const entry = this._entry;
    if (!entry.url.trim()) return nothing;
    const rules = this.rules ?? linkRules(this.field);
    const view = viewLink(entry.url, rules);
    const name = entry.label ?? view.rule?.name ?? linkText(view.url);
    const body = this._body(entry, view, name, rules);
    if (!this.card) {
      return html`<div class="link-line">
        <div class="link-body">${body}</div>
        ${this._menu(view, name)}
      </div>`;
    }
    return html`<div class="str-card str-outlined card" part="card">
      <div class="card-head">
        <div class="str-card-header">
          <span class="str-card-icon" aria-hidden="true">${iconOf(entry, view)}</span>
          <div>
            <p class="str-card-title">${name}</p>
            <p class="str-card-subtitle">${entry.description ?? linkText(view.url)}</p>
          </div>
        </div>
        ${this._menu(view, name)}
      </div>
      ${body}
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-link': StrLink;
  }
}
