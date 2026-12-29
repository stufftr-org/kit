/**
 * <str-concord-access>: who may read and write in a channel: everyone, or only the roles and people
 * chosen. In a community on Concord's older roles, which don't have this, it says so instead.
 */

import '@stufftr/ui/web/choice-list';
import '@stufftr/ui/web/dialog';
import '@stufftr/ui/web/tick-list';
import { nameOf } from '@stufftr/chat';
import type { TickItem } from '@stufftr/ui/web/tick-list';
import { css, html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import type { ChannelAccess, ChannelGuest } from '../managers';
import { channelOf } from '../sections';
import { ConcordSection } from './sectionElement';

type Right = 'reads' | 'writes';

/** More people than this get a search field */
const SEARCH_FROM = 8;

const keyOf = ({ kind, id }: Pick<ChannelGuest, 'kind' | 'id'>): string => `${kind}:${id}`;

@customElement('str-concord-access')
export class StrConcordAccess extends ConcordSection {
  static override styles = [
    ...ConcordSection.styles,
    css`
      .fields {
        display: flex;
        flex-direction: column;
        gap: var(--str-space-3);
      }
    `,
  ];

  /** What the open dialog shows; nothing changes before it is saved */
  @state() _draft?: ChannelAccess;
  @state() _search = '';

  get _access(): ChannelAccess | undefined {
    const { _at: at, context } = this;
    return at && context && at.manager.access(at.id, channelOf(context));
  }

  _nameOf({ kind, id, ready, name }: ChannelGuest): string {
    if (kind === 'member') return nameOf(id, this.context?.chat.nicknames());
    return ready ? this._m.roles[ready].name : (name ?? id);
  }

  _set(change: Partial<ChannelAccess>): void {
    if (this._draft) this._draft = { ...this._draft, ...change };
  }

  _tick(right: Right, key: string, has: boolean): void {
    this._set({
      guests: (this._draft?.guests ?? []).map((g) =>
        keyOf(g) === key ? { ...g, [right]: has } : g
      ),
    });
  }

  async _save(): Promise<void> {
    const { _draft: draft, context } = this;
    if (!draft || !context) return;
    const channel = channelOf(context);
    // Who writes is chosen only where all read; the draft keeps it while the user looks at both. A
    // channel that is both already, from another app, isn't changed silently: saving says why
    const { isPrivate, isRestricted } = this._access ?? draft;
    const isBoth = isPrivate && isRestricted;
    const change = draft.isPrivate && !isBoth ? { ...draft, isRestricted: false } : draft;
    if (await this._change((manager, id) => manager.setAccess(id, channel, change)))
      this._draft = undefined;
  }

  /** Who may, once not everyone does */
  _guests(right: Right, draft: ChannelAccess) {
    const m = this._m;
    const search = this._search.trim().toLowerCase();
    const items = (kind: ChannelGuest['kind']): TickItem[] =>
      draft.guests
        .filter((g) => g.kind === kind)
        .filter((g) => !search || g[right] || this._nameOf(g).toLowerCase().includes(search))
        .map((g) => ({
          id: keyOf(g),
          label: this._nameOf(g),
          checked: g[right],
          disabled: this._busy || !g.canChange,
        }));
    const list = (label: string, kind: ChannelGuest['kind']) => html`<str-tick-list
      label=${label}
      .items=${items(kind)}
      @change=${(e: CustomEvent<{ id: string; checked: boolean }>) => {
        e.stopPropagation();
        this._tick(right, e.detail.id, e.detail.checked);
      }}
    ></str-tick-list>`;
    return html`${list(m.accessRoles, 'role')} ${list(m.accessPeople, 'member')}`;
  }

  _choice(right: Right, draft: ChannelAccess) {
    const m = this._m;
    const isClosed = right === 'reads' ? draft.isPrivate : draft.isRestricted;
    return html`<str-choice-list
        label=${right === 'reads' ? m.whoReads : m.whoWrites}
        value=${isClosed ? 'some' : 'all'}
        ?disabled=${this._busy}
        .options=${[
          { value: 'all', label: right === 'reads' ? m.allRead : m.allWrite },
          {
            value: 'some',
            label: m.someOnly,
            description: right === 'reads' ? m.someReadHint : m.someWriteHint,
          },
        ]}
        @change=${(e: CustomEvent<string>) => {
          const isSome = e.detail === 'some';
          this._set(right === 'reads' ? { isPrivate: isSome } : { isRestricted: isSome });
        }}
      ></str-choice-list>
      ${isClosed ? this._guests(right, draft) : nothing}`;
  }

  _dialog(draft: ChannelAccess) {
    const m = this._m;
    const close = (): void => {
      if (!this._busy) this._draft = undefined;
    };
    const isLong = draft.guests.length > SEARCH_FROM && (draft.isPrivate || draft.isRestricted);
    return html`<str-dialog open heading=${m.access} @close=${close}>
      <div class="fields">
        ${
          isLong
            ? html`<input
                class="str-input"
                type="search"
                aria-label=${m.searchPeople}
                placeholder=${m.searchPeople}
                .value=${this._search}
                @input=${(e: Event) => {
                  this._search = (e.target as HTMLInputElement).value;
                }}
              />`
            : nothing
        }
        ${this._choice('reads', draft)} ${draft.isPrivate ? html`<div class="str-hint">${m.privateWriters}</div>` : this._choice('writes', draft)}
        <div class="str-hint">${m.accessHint}</div>
        ${this._errorView()}
        <div class="str-dialog-actions">
          <button type="button" class="str-button" ?disabled=${this._busy} @click=${close}>
            ${m.cancel}
          </button>
          <button
            type="button"
            class="str-button str-filled"
            ?disabled=${this._busy}
            @click=${() => void this._save()}
          >
            ${this._busy ? m.working : m.save}
          </button>
        </div>
      </div>
    </str-dialog>`;
  }

  override render() {
    const { _access: access, _m: m, _draft: draft } = this;
    if (!access) return html`<div>${m.oldRoles}</div>`;
    return html`<div>
        ${access.isPrivate ? m.someReadNow : m.allRead}. ${access.isRestricted ? m.someWriteNow : m.allWrite}.
      </div>
      ${
        access.mayChange
          ? html`<button
              type="button"
              class="str-button str-small"
              @click=${() => {
                this._error = '';
                this._search = '';
                this._draft = access;
              }}
            >
              ${m.changeAccess}
            </button>`
          : nothing
      }
      ${draft ? this._dialog(draft) : nothing}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-concord-access': StrConcordAccess;
  }
}
