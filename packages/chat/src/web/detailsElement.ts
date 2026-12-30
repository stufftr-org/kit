/**
 * <str-chat-details>: "Details" of a community, a chat or channel, a message or a person: a panel at
 * the side, on a phone a page. The chat's own rows, then what packages registered for it
 * (`panels.ts`), then what can't be undone. `.target` says of what (`DetailsTarget`); what a row
 * leads to shows in the same panel, with Back. Fires `close`, `chat-open-id` (a chat's id),
 * `chat-jump` (a message's id) and `chat-left` (the conversation). Parts: `dialog`, `header`,
 * `button`, `card`, `avatar`, `badge`, `input`.
 */

import { fail, ok } from '@stufftr/core/helpers/result';
import { loadAction } from '@stufftr/plugins/actions';
import { fetchProfiles } from '@stufftr/signer';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/dialog';
import { html, nothing, type TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { keyed } from 'lit/directives/keyed.js';
import type { Chat } from '../chat';
import { endOf, mayRemove } from '../chatDetails';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from '../chatMessages';
import { communityKey } from '../communities';
import { switchTransport } from '../openConversation';
import {
  isPanelRow,
  type PanelContext,
  type PanelRow,
  type PanelView,
  sectionsOf,
} from '../panels';
import { nameOf, profileNameOf } from '../people';
import { removeFromGroup, removesByMoving } from '../removeFromGroup';
import { transportName } from '../security';
import type { ChatSettings } from '../settings';
import type { Result, SecurityLevel, TransportId } from '../types';
import {
  addPeopleDialog,
  type ChatQuestion,
  leaveQuestion,
  questionDialog,
  renameDialog,
} from './chatDialogs';
import { menuItems, menuItemView } from './chatMenu';
import type { DetailsTarget } from './details';
import { ownDetails, type Subject } from './detailsPanels';
import { detailsRow } from './detailsParts';
import { detailsStyles } from './detailsStyles';
import { formStyles } from './listStyles';

/** What the panel shows: details, or an element a row leads to */
type Step = DetailsTarget | { label: string; view: HTMLElement };

@customElement('str-chat-details')
export class StrChatDetails extends StrElement {
  static override styles = [...strStyles, formStyles, detailsStyles];

  @property({ attribute: false }) chat?: Chat;
  @property({ attribute: false }) target?: DetailsTarget;
  @property({ attribute: false }) messages: ChatMessages = DEFAULT_CHAT_MESSAGES;
  @property({ attribute: 'min-security' }) minSecurity: SecurityLevel = 'public';
  @property({ attribute: false }) allowDowngrade = true;

  /** The last one shows; Back takes it away */
  @state() _steps: readonly Step[] = [];
  @state() _settings: ChatSettings = {};
  /** The community's own settings */
  @state() _community: ChatSettings = {};
  @state() _asking?: ChatQuestion;
  @state() _typing?: 'name' | 'people';
  /** Those to add, picked in "Add people" */
  @state() _people: readonly string[] = [];
  @state() _busy = false;
  @state() _error = '';
  @state() _allPeople = false;
  /** Packages' elements, kept while the panel is open so that what is typed in them stays */
  @state() _views: ReadonlyMap<string, HTMLElement> = new Map();
  /** Those whose code couldn't be loaded, e.g. offline: the user may try again */
  @state() _failed: ReadonlySet<string> = new Set();
  readonly _loading = new Set<string>();
  _loads = 0;
  _stop?: () => void;

  override connectedCallback(): void {
    super.connectedCallback();
    this._follow();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._stop?.();
    this._stop = undefined;
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('target')) {
      this._to(this.target ? [this.target] : []);
      void this._openItem();
    }
    if (changed.has('chat')) this._follow();
  }

  override updated(changed: Map<string, unknown>): void {
    // Left or deleted, maybe on another device
    if (changed.size > 0 && this.chat && this.target && !this._subject()) this._close();
  }

  /** Goes on to the item the details were opened at */
  async _openItem(): Promise<void> {
    const { target } = this;
    const subject = this._subject();
    if (!target?.item || !subject) return;
    const { chat, conversation } = subject;
    const item = menuItems(this, chat, conversation, this.messages).find(
      (i) => i.id === target.item
    );
    if (!item) return;
    const view = await menuItemView(item, chat, conversation, this.messages);
    if (target === this.target) this._pushView(item.label ?? item.id, view);
  }

  _follow(): void {
    this._stop?.();
    this._stop = this.chat?.subscribe(() => {
      void this._load();
      this.requestUpdate();
    });
    void this._load();
  }

  _to(steps: readonly Step[]): void {
    this._steps = steps;
    this._error = '';
    this._allPeople = false;
    this._views = new Map();
    this._failed = new Set();
    void this._load();
  }

  _push(step: Step): void {
    this._to([...this._steps, step]);
  }

  _back(): void {
    this._to(this._steps.slice(0, -1));
  }

  _close(): void {
    if (this._steps.length === 0) return;
    this._to([]);
    this.dispatchEvent(new Event('close'));
  }

  _subject(): Subject | undefined {
    const { chat, target } = this;
    const conversation = target && chat?.conversation(target.conversation);
    const transport = chat?.transports.find((t) => t.id === conversation?.transport);
    return chat && conversation && transport ? { chat, conversation, transport } : undefined;
  }

  async _load(): Promise<void> {
    this._loads += 1;
    const load = this._loads;
    const subject = this._subject();
    if (!subject) return;
    const { chat, conversation } = subject;
    const key = communityKey(conversation);
    const [settings, community] = await Promise.all([
      chat.settings(conversation.id),
      key ? chat.settings(key) : {},
    ]);
    if (load !== this._loads) return;
    this._settings = settings;
    this._community = community;
    if ((await fetchProfiles([...conversation.members])).size > 0) this.requestUpdate();
  }

  /** Runs what a row does; the panel shows its error */
  async _do(run: () => Promise<Result<unknown>>): Promise<boolean> {
    if (this._busy) return false;
    this._busy = true;
    this._error = '';
    const done = await run().catch((e: unknown) => ({
      success: false as const,
      error: e instanceof Error ? e : new Error(String(e)),
    }));
    this._busy = false;
    if (!done.success) this._error = this.messages.failed(done.error.message);
    return done.success;
  }

  _tell(type: string, detail: unknown): void {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  _endLabel({ community }: Subject['conversation'], how: 'leave' | 'delete'): string {
    const m = this.messages;
    if (how === 'delete') return m.deleteHere;
    return community ? m.leaveCommunity : m.leave;
  }

  /** Asks, then leaves the chat or community, or deletes what is left of it here */
  _end({ chat, conversation }: Subject, how: 'leave' | 'delete'): void {
    const m = this.messages;
    const { closed: _, ...left } = conversation;
    // Of a closed channel, only the channel would seem to be gone
    const gone = how === 'leave' ? left : conversation;
    this._asking = {
      message: leaveQuestion(conversation, how, m),
      confirm: this._endLabel(conversation, how),
      danger: true,
      run: () =>
        void this._do(async () =>
          how === 'delete'
            ? ok(await chat.deleteClosed(conversation.id))
            : chat.leave(conversation.id)
        ).then((isDone) => {
          if (!isDone) return;
          this._tell('chat-left', gone);
          this._close();
        }),
    };
  }

  /** Asks, then continues with the same people over a less or more secure transport */
  _switch({ chat, conversation }: Subject, transport: TransportId): void {
    const m = this.messages;
    const continueWith = m.continueWith(transportName(transport, m));
    const isLess = chat.transports.find((t) => t.id === transport)?.level !== 'high';
    this._asking = {
      message: isLess ? `${continueWith}? ${m.lessWarning}` : `${continueWith}?`,
      confirm: continueWith,
      run: () =>
        void this._do(async () => {
          const opened = await switchTransport(chat, conversation.members, transport);
          if (opened.type !== 'open')
            return opened.type === 'error' ? fail(opened.error) : ok(undefined);
          const { id } = opened.conversation;
          // The user's choice: a better one isn't offered later
          if (isLess) await chat.configure(id, { acceptedDowngrade: true });
          this._tell('chat-open-id', id);
          this._close();
          return ok(undefined);
        }),
    };
  }

  /** One who can't be added doesn't keep the others out */
  _add({ chat, conversation }: Subject, people: readonly string[]): void {
    this._typing = undefined;
    this._people = [];
    void this._do(async () => {
      const errors: string[] = [];
      for (const person of people) {
        const added = await chat.invite(conversation.id, person);
        if (!added.success)
          errors.push(`${nameOf(person, chat.nicknames())}: ${added.error.message}`);
      }
      return errors.length > 0 ? fail(errors.join('\n')) : ok(undefined);
    });
  }

  /** Asks, then takes the person out of the group */
  _remove({ chat, conversation }: Subject, person: string): void {
    const m = this.messages;
    const name = nameOf(person, chat.nicknames());
    const isMove = removesByMoving(chat, conversation);
    this._asking = {
      message: isMove ? m.groupMoveConfirm(name) : m.removeFromGroupConfirm(name),
      confirm: m.removeFromGroup,
      danger: true,
      run: () =>
        void this._do(async () => {
          // Others read the text: the user's own nickname for them stays private
          const text = m.groupMoved(profileNameOf(person), conversation.title);
          const left = await removeFromGroup(chat, conversation.id, person, text);
          if (left.success && isMove) this._tell('chat-open-id', left.data.id);
          return left;
        }).then((isDone) => {
          if (!isDone) return;
          if (this._steps.length > 1 && !isMove) this._back();
          else this._close();
        }),
    };
  }

  _context({ chat, conversation }: Subject, target: DetailsTarget): PanelContext {
    const { entry, person } = target;
    const id = entry?.message.id;
    const message = chat.messages(conversation.id).find((e) => e.id === id) ?? entry?.message;
    return {
      chat,
      conversation,
      ...(message ? { message } : {}),
      ...(person ? { person } : {}),
      messages: this.messages,
    };
  }

  _packageRow(row: PanelRow, context: () => PanelContext): TemplateResult {
    const { label, confirm, isDanger = false } = row;
    const go = () => void this._do(() => row.run(context()));
    const run = confirm
      ? () => {
          this._asking = { message: confirm, confirm: label, danger: isDanger, run: go };
        }
      : go;
    return detailsRow({ label, run, isDanger, isDisabled: this._busy });
  }

  _packageView({ id, label, tagName, attributes = {} }: PanelView, context: PanelContext) {
    const view = this._views.get(id);
    const hasFailed = this._failed.has(id);
    const make = () => {
      if (this._views.has(id)) return;
      const made = document.createElement(tagName);
      for (const [name, value] of Object.entries(attributes)) made.setAttribute(name, value);
      this._views = new Map([...this._views, [id, made]]);
    };
    const fail = (error: unknown) => {
      this._failed = new Set([...this._failed, id]);
      this._error = this.messages.failed(error instanceof Error ? error.message : String(error));
    };
    const again = () => {
      this._error = '';
      this._failed = new Set([...this._failed].filter((failed) => failed !== id));
    };
    if (view) Object.assign(view, { context });
    else if (!hasFailed && !this._loading.has(id)) {
      this._loading.add(id);
      void loadAction(id)
        .then(make, fail)
        .finally(() => this._loading.delete(id));
    }
    return html`<str-section label=${label}
      >${hasFailed ? detailsRow({ label: this.messages.retry, run: again }) : (view ?? nothing)}</str-section
    >`;
  }

  /** What packages registered for the panel, and last what can't be undone */
  _sections(subject: Subject, target: DetailsTarget) {
    const context = this._context(subject, target);
    const now = () => this._context(this._subject() ?? subject, target);
    const sections = sectionsOf(target.panel, context);
    const isLast = (s: (typeof sections)[number]) => isPanelRow(s) && !!s.isDanger;
    const { panel, person } = target;
    const canRemove =
      panel === 'chat:person' &&
      !!person &&
      mayRemove({ ...subject, pubkey: subject.chat.pubkey }, person);
    const end =
      panel === 'chat:community' || panel === 'chat:conversation'
        ? endOf(subject.conversation, panel)
        : undefined;
    return html`${sections
      .filter((s) => !isLast(s))
      .map((s) => (isPanelRow(s) ? this._packageRow(s, now) : this._packageView(s, context)))}
      <div>
        ${sections.filter((s) => isPanelRow(s) && isLast(s)).map((s) => this._packageRow(s as PanelRow, now))}
        ${
          canRemove
            ? detailsRow({
                label: this.messages.removeFromGroup,
                run: () => this._remove(subject, person),
                isDanger: true,
                isDisabled: this._busy,
              })
            : nothing
        }
        ${
          end
            ? detailsRow({
                label: this._endLabel(subject.conversation, end),
                run: () => this._end(subject, end),
                isDanger: true,
                isDisabled: this._busy,
              })
            : nothing
        }
      </div>`;
  }

  _pushView(label: string, view: HTMLElement): void {
    view.addEventListener('close', () => this._back(), { once: true });
    view.addEventListener('chat-jump', (e) => {
      this._tell('chat-jump', (e as CustomEvent<string>).detail);
      this._close();
    });
    this._push({ label, view });
  }

  _heading(step: Step, { conversation }: Subject): string {
    if ('view' in step) return step.label;
    const m = this.messages;
    return {
      'chat:community': m.communityDetails,
      'chat:conversation': conversation.community ? m.channelDetails : m.chatDetails,
      'chat:message': m.messageDetails,
      'chat:person': m.personDetails,
    }[step.panel];
  }

  _dialogs(subject: Subject) {
    const m = this.messages;
    const close = () => {
      this._typing = undefined;
      this._people = [];
    };
    if (this._asking) {
      return questionDialog(this._asking, m, () => {
        this._asking = undefined;
      });
    }
    if (this._typing === 'people') {
      return addPeopleDialog(subject, this._people, m, {
        people: (pubkeys) => {
          this._people = pubkeys;
        },
        add: () => this._add(subject, this._people),
        close,
      });
    }
    if (this._typing === 'name') {
      return renameDialog(this._settings.title ?? '', m, {
        save: (title) => {
          close();
          void subject.chat.configure(subject.conversation.id, { title: title.trim() });
        },
        close,
      });
    }
    return nothing;
  }

  override render() {
    const { messages: m, _steps: steps } = this;
    const step = steps.at(-1);
    const subject = this._subject();
    if (!step || !subject) return nothing;
    return html`<str-dialog
        side
        open
        backdrop-close
        exportparts="dialog, header, button"
        heading=${this._heading(step, subject)}
        @close=${() => this._close()}
      >
        ${
          steps.length > 1
            ? html`<button
                slot="start"
                type="button"
                class="str-icon-button"
                part="button"
                aria-label=${m.backInDetails}
                title=${m.backInDetails}
                @click=${() => this._back()}
              >
                ←
              </button>`
            : nothing
        }
        ${this._error ? html`<div class="error str-message str-error" role="alert">${this._error}</div>` : nothing}
        ${
          'view' in step
            ? step.view
            : keyed(
                step,
                html`<div class="content" aria-busy=${this._busy ? 'true' : 'false'}>
                  ${ownDetails(this, subject, step)} ${this._sections(subject, step)}
                </div>`
              )
        }
      </str-dialog>
      ${this._dialogs(subject)}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-details': StrChatDetails;
  }
}
