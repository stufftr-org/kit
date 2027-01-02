/**
 * <str-person>: a person's card (#42): picture, name, address (not checked), website, what they say
 * of themselves, Follow (<str-follow>) and their QR code, which tells the app that scans it where
 * their posts are (#502), and plugins' buttons (actions at `person:card`, e.g. Zap, #124). `person`: npub, nprofile or hex key; without it, the reader.
 * `chat-link`: the address that opens a chat with them, `{npub}` for the person, for "Start chat".
 * Parts: `avatar`, `title`, `text`, `link`, `button`, `error`.
 */

import { pictureUrl, shortUrl, webUrl } from '@stufftr/core/helpers/url';
import { encodeNpub } from '@stufftr/core/nostr/nip19';
import { type Action, onActionsChange } from '@stufftr/plugins/actions';
import {
  fetchProfiles,
  getCachedProfile,
  knownPublicKey,
  onKnownPublicKeyChange,
} from '@stufftr/signer';
import { avatar, StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/copy';
import '@stufftr/ui/web/dialog-button';
import { html, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { personFromText } from '../core';
import { profileQrText } from '../profileQr';
import { profileName } from '../search';
import './follow';
import { loadPersonAction, personActions } from './personActions';
import { DEFAULT_PERSON_MESSAGES, type PersonMessages } from './personMessages';
import { personStyles } from './personStyles';

/** The page's own address or a web address; anything else (`javascript:`) is none */
const chatAddress = (link: string, npub: string): string | undefined =>
  link && URL.canParse(link, location.href)
    ? webUrl(new URL(link.replaceAll('{npub}', npub), location.href).href)
    : undefined;

@customElement('str-person')
export class StrPerson extends StrElement {
  static override styles = [...strStyles, personStyles];

  @property() person = '';
  @property({ attribute: 'chat-link' }) chatLink = '';
  @property({ attribute: false }) messages: Partial<PersonMessages> = {};

  /** What the QR code says, once it was opened */
  @state() _qr = '';

  /** The plugins' buttons opened so far (`personActions`), by id */
  @state() _opened: ReadonlySet<string> = new Set();

  _stop?: () => void;
  _stopActions?: () => void;

  get _who(): { pubkey: string; relay?: string } | undefined {
    const self = knownPublicKey();
    return this.person ? personFromText(this.person) : self ? { pubkey: self } : undefined;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this._stop = onKnownPublicKeyChange(() => void this._read());
    this._stopActions = onActionsChange(() => this.requestUpdate());
    void this._read();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._stop?.();
    this._stopActions?.();
  }

  override willUpdate(changed: PropertyValues): void {
    if (changed.has('person') && this.hasUpdated) void this._read();
  }

  async _read(): Promise<void> {
    this._qr = '';
    this.requestUpdate();
    const who = this._who;
    if (!who) return;
    await fetchProfiles([who.pubkey], who.relay ? { hints: [who.relay] } : {}).catch(() => {});
    this.requestUpdate();
  }

  async _makeQr(pubkey: string): Promise<void> {
    const [text] = await Promise.all([profileQrText(pubkey), import('@stufftr/plugin-qr/web')]);
    if (text && this._who?.pubkey === pubkey) this._qr = text;
  }

  async _openAction(action: Action): Promise<void> {
    if (await loadPersonAction(action)) this._opened = new Set([...this._opened, action.id]);
  }

  override render() {
    const m = { ...DEFAULT_PERSON_MESSAGES, ...this.messages };
    const pubkey = this._who?.pubkey;
    if (!pubkey) return this.person ? nothing : html`<p class="str-hint">${m.signIn}</p>`;
    const profile = getCachedProfile(pubkey);
    const name = profileName(pubkey, profile);
    const website = webUrl(profile?.website);
    const npub = encodeNpub(pubkey) ?? pubkey;
    const isOwn = pubkey === knownPublicKey();
    const chat = !isOwn && chatAddress(this.chatLink, npub);
    return html`<div class="who">
        ${avatar(name, pictureUrl(profile?.picture))}
        <div>
          <div class="name" part="title">${name}</div>
          ${profile?.nip05 ? html`<div class="str-hint">${profile.nip05}</div>` : nothing}
          ${
            website
              ? html`<a part="link" href=${website} target="_blank" rel="noopener noreferrer nofollow"
                  >${shortUrl(website)}</a
                >`
              : nothing
          }
        </div>
      </div>
      ${profile?.about ? html`<p class="about" part="text">${profile.about}</p>` : nothing}
      <div class="actions">
        <str-follow
          person=${pubkey}
          .messages=${this.messages}
          exportparts="button, error"
        ></str-follow>
        ${
          chat
            ? html`<a class="str-button str-tonal" part="link" href=${chat}>${m.startChat}</a>`
            : nothing
        }
        ${isOwn ? nothing : personActions({ npub, name }, this._opened, (action) => void this._openAction(action))}
        <str-dialog-button
          label=${m.qrCode}
          heading=${name}
          exportparts="button"
          @str-open=${() => void this._makeQr(pubkey)}
        >
          ${this._qr ? html`<str-qr text=${this._qr} caption=${npub} .showLink=${false}></str-qr>` : nothing}
        </str-dialog-button>
        <str-copy variant="outlined" label=${m.copyKey} text=${npub}></str-copy>
      </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-person': StrPerson;
  }
}
