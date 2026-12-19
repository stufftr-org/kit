/**
 * <str-tabs>: one of several panels, chosen by its tab. Its tabs are its `<str-tab>` children
 * (each with its content inside it), or `tabs` (`{ id, label, icon?, disabled? }`), each panel's
 * content being the children with that id as their `slot`. `selected` is the shown tab's id
 * (default the first). Fires `str-select` (detail `{ selected }`) when the user chose a tab.
 * `align`: where the tabs are in their row. Parts: `header`, `tab`, `content`.
 */

import { css, html, nothing, type PropertyValues } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import { iconOrText } from './icon';
import { igniteScope } from './ignite/scope';
import { StrElement } from './strElement';
import { strStyles } from './styles';
import type { StrTab } from './tab';
import './tab';

/** A `<str-tab>` child's id: its `tabId`, else its place */
const tabIdOf = (tab: StrTab, index: number): string => tab.tabId || `tab-${index}`;

export interface TabItem {
  id: string;
  label: string;
  /** An icon's name (`strIcons`) or an emoji */
  icon?: string;
  disabled?: boolean;
}

@customElement('str-tabs')
export class StrTabs extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: block;
        min-width: 0;
      }
      /* Room between the tabs and a panel, for labels and focus rings */
      igc-tab::part(tab-body) {
        padding-block-start: var(--str-space-2);
      }
    `,
  ];

  @property({ type: Array }) tabs: readonly TabItem[] = [];
  @property() selected = '';
  @property() align: 'start' | 'center' | 'end' | 'justify' = 'start';

  _scope = igniteScope(this, 'tabs');
  _observer = new MutationObserver(() => this.requestUpdate());
  _onTabChange = () => this.requestUpdate();

  /** Its `<str-tab>` children */
  get _children(): StrTab[] {
    return [...this.children].filter((child): child is StrTab => child.localName === 'str-tab');
  }

  /** Its tabs: from its `<str-tab>` children if it has any, else `tabs` */
  get _items(): readonly TabItem[] {
    const children = this._children;
    if (children.length === 0) return this.tabs;
    return children.map((tab, i) => ({
      id: tabIdOf(tab, i),
      label: tab.label,
      ...(tab.icon ? { icon: tab.icon } : {}),
      ...(tab.disabled ? { disabled: true } : {}),
    }));
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this._observer.observe(this, { childList: true });
    this.addEventListener('str-tab-change', this._onTabChange);
  }

  override disconnectedCallback(): void {
    this._observer.disconnect();
    this.removeEventListener('str-tab-change', this._onTabChange);
    super.disconnectedCallback();
  }

  /** The shown tab: the chosen one if there is one, else the first that can be chosen */
  _shown(): string {
    const items = this._items;
    const known = items.find((tab) => tab.id === this.selected);
    return (known ?? items.find((tab) => !tab.disabled))?.id ?? '';
  }

  override willUpdate(_changed: PropertyValues): void {
    this.selected = this._shown();
    this._children.forEach((tab, i) => {
      tab.active = tabIdOf(tab, i) === this.selected;
    });
  }

  _onChange(e: CustomEvent<{ id: string }>): void {
    if ((e.target as Element).localName !== 'igc-tabs') return;
    e.stopPropagation();
    const selected = e.detail.id;
    if (!selected || selected === this.selected) return;
    this.selected = selected;
    this.dispatchEvent(new CustomEvent('str-select', { detail: { selected } }));
  }

  override render() {
    const own = this._children.length > 0;
    // `<str-tab>` children show themselves (only the active one); else the panels by slot name
    const panel = (id: string) => (own ? nothing : html`<slot name=${id}></slot>`);
    // Until the library has loaded: the shown panel
    if (!this._scope.ready)
      return own ? html`<slot></slot>` : html`<slot name=${this.selected}></slot>`;
    return html`${this._scope.render(html`<igc-tabs
      exportparts="header: header"
      alignment=${this.align}
      @igcChange=${this._onChange}
    >
      ${repeat(
        this._items,
        (tab) => tab.id,
        (tab) => html`<igc-tab
          id=${tab.id}
          exportparts="tab-header: tab, tab-body: content"
          label=${tab.label}
          .selected=${tab.id === this.selected}
          ?disabled=${tab.disabled}
        >
          ${tab.icon ? html`<span slot="prefix">${iconOrText(tab.icon)}</span>` : nothing}
          ${panel(tab.id)}
        </igc-tab>`
      )}
    </igc-tabs>`)}${own ? html`<div part="content"><slot></slot></div>` : nothing}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-tabs': StrTabs;
  }
}
