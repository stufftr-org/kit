/**
 * <str-section-menu>: its `<str-section>` children as a menu beside them, one section shown at a
 * time (#696, Q35; `StrMenu` in a spec). The sections inside each are its sub-entries: picking one
 * shows its section and scrolls to it. `selected` is the shown section's id (default the first);
 * a sub-section's id shows the section it is in. Fires `str-select` (`{ selected }`) when the
 * user picked an entry. On a narrow screen the menu sits above. `.messages`
 * (`SectionMenuMessages`) names the menu. With `no-nav` only the shown section is there, e.g. when
 * an app's own menu lists the sections. Parts: `nav`, `button`, `content`.
 */

import { html, nothing, type TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { iconOrText } from './icon';
import type { StrSection } from './section';
import { DEFAULT_SECTION_MENU_MESSAGES, type SectionMenuMessages } from './sectionMenuMessages';
import { sectionMenuStyles } from './sectionMenuStyles';
import { innerSections, navSections } from './sectionNav';
import { StrElement } from './strElement';
import { strStyles } from './styles';

export { DEFAULT_SECTION_MENU_MESSAGES, type SectionMenuMessages } from './sectionMenuMessages';

/** The top section `id` is, or is inside */
function topOf(sections: readonly StrSection[], id: string): StrSection | undefined {
  if (!id) return undefined;
  const inside = `#${CSS.escape(id)}`;
  return sections.find((section) => section.id === id || section.querySelector(inside));
}

@customElement('str-section-menu')
export class StrSectionMenu extends StrElement {
  static override styles = [...strStyles, sectionMenuStyles];

  @property() selected = '';
  /** Without the menu itself: something else lists the sections and sets `selected` */
  @property({ type: Boolean, reflect: true, attribute: 'no-nav' }) noNav = false;
  @property({ attribute: false }) messages?: Partial<SectionMenuMessages>;

  _observer = new MutationObserver(() => this.requestUpdate());
  _onSectionChange = () => this.requestUpdate();

  get _m(): SectionMenuMessages {
    return { ...DEFAULT_SECTION_MENU_MESSAGES, ...this.messages };
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this._observer.observe(this, { childList: true, subtree: true });
    this.addEventListener('str-section-change', this._onSectionChange);
  }

  override disconnectedCallback(): void {
    this._observer.disconnect();
    this.removeEventListener('str-section-change', this._onSectionChange);
    super.disconnectedCallback();
  }

  /** The shown section: the one selected (or the one it is in), else the first that can be */
  _shown(sections: readonly StrSection[]): StrSection | undefined {
    return topOf(sections, this.selected) ?? sections.find((section) => !section.disabled);
  }

  override willUpdate(): void {
    const sections = navSections(this);
    const shown = this._shown(sections);
    for (const section of sections) {
      section.nav = true;
      section.active = section === shown;
    }
  }

  _pick(id: string): void {
    const sections = navSections(this);
    const top = topOf(sections, id);
    if (!top) return;
    this.selected = id;
    this.dispatchEvent(new CustomEvent('str-select', { detail: { selected: id } }));
    if (top.id !== id) {
      void this.updateComplete.then(() =>
        top.querySelector(`#${CSS.escape(id)}`)?.scrollIntoView({ block: 'start' })
      );
    }
  }

  _entry(section: StrSection, current: boolean, depth: number): TemplateResult {
    const inner = innerSections(section);
    return html`<li>
      <button
        type="button"
        part="button"
        class="str-list-item ${current ? 'str-active' : ''}"
        style="padding-inline-start: calc(var(--str-space-4) * ${depth + 1})"
        aria-current=${current ? 'true' : 'false'}
        ?disabled=${section.disabled}
        @click=${() => this._pick(section.id)}
      >
        ${section.icon ? html`<span class="icon">${iconOrText(section.icon)}</span>` : nothing}
        <span>${section.label || section.id}</span>
      </button>
      ${
        inner.length > 0
          ? html`<ul class="str-list">
              ${inner.map((child) => this._entry(child, child.id === this.selected, depth + 1))}
            </ul>`
          : nothing
      }
    </li>`;
  }

  override render() {
    const sections = navSections(this);
    const shown = this._shown(sections);
    const content = html`<div class="content" part="content"><slot></slot></div>`;
    if (this.noNav) return content;
    return html`<nav part="nav" aria-label=${this._m.label}>
        <ul class="str-list">
          ${sections.map((section) =>
            this._entry(
              section,
              section === shown && (this.selected === '' || this.selected === section.id),
              0
            )
          )}
        </ul>
      </nav>
      ${content}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-section-menu': StrSectionMenu;
  }
}
