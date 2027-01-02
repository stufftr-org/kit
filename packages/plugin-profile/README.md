# @stufftr/plugin-profile

People field for stufftr: pick people the user knows and follows, find others by name, or paste an `npub`, each with an optional role.
Written as `p` tags, `["p", <pubkey>, <relay>, <role>]`, as NIP-52 lists an event's participants (hosts, speakers).
Without roles, plain mentions.

```bash
npm install @stufftr/plugin-profile
```

## Main entry (no UI)

```ts
import {
  profilePlugin,
  personFromText,
  peopleFromTags,
  personTag,
  searchProfiles,
  type Person,
} from '@stufftr/plugin-profile';

const person = personFromText('npub1…'); // { pubkey } or undefined
const found = await searchProfiles('alice'); // [{ pubkey, profile }]
```

A field's value is a list of `Person`: `{ pubkey, role?, relay? }` (hex pubkey).

| Export                                     | Does                                                                     |
| ------------------------------------------ | ------------------------------------------------------------------------ |
| `profilePlugin`                            | The plugin: `check` (keys, the schema's `maxItems`), `extraTags` (the `p` tags), `resolveFromTags`; in form JSON people are `{ name, role }`, and a name becomes a person only when exactly one profile has it (tagging notifies, so unsure matches are left out) |
| `personFromText(text)`                     | The person in an `npub`, `nprofile` (its first relay hint), hex key or `nostr:` link |
| `personTag(person)`, `peopleFromTags(tags, tagName?)` | A person's `p` tag; the people in an event's tags, each once  |
| `withPerson(people, person)`, `withoutPerson(people, pubkey)` | Adding (or updating a role) and removing            |
| `fieldRoles(field)`                        | The roles a field suggests (`input.roles`)                            |
| `searchProfiles(query, { relays?, limit?, settleMs?, onFound? })` | Profiles (kind 0) matching a name, through NIP-50 search relays; names starting with the query first; 2 characters at least. Resolves `settleMs` (1 s) after the first relay answered; `onFound` gets the results as each relay answers |
| `personDetail(pubkey, profile?)`, `shortNpub(pubkey)` | What tells people of the same name apart: their NIP-05 or zap address (not checked) and the start of their npub |
| `DEFAULT_SEARCH_RELAYS`, `profileName(pubkey, profile?)` | The relays searched by default; what a profile is called |

| `findPeople(query, sources?)`              | People for a query: those the user knows (`nearPeople`), then found by name; each once, at most `limit` (12) |
| `nearPeople(query, sources?)`              | Only those the user knows: `known` (e.g. the people they chat with), then their follows, each with its `relation` (`'known'`, `'follows'`); matching names first (name start, a word's start, anywhere or the NIP-05 address); nothing typed lists them all. Waits at most `waitMs` (1.5 s) for the follow list and profiles; they keep loading for the next time |
| `fetchFollows(pubkey, relays?)`, `readFollows(pubkey, relays?)`, `followsOf(list)` | Whom someone follows (their newest kind 3, read once per page): the first 500, or all; the pubkeys of a follow list |
| `addPersonToList(pubkey, list)` | Puts someone on a public list of the user's: `{ kind: 3 }` (whom they follow) or `{ kind: 30000, d }`. Fails when the list isn't found on the user's relays: a new one would take everybody else off it |
| `removePersonFromList(pubkey, list)` | Takes someone off such a list; everything else in it stays, also what is encrypted |
| `onFollowsChange(listener)` | Calls it when the user followed or unfollowed somebody on this page; returns the stop |
| `profileQrText(pubkey, relays?)` | What a person's QR code says: `nostr:nprofile1…` with up to three relays they write to |
| `personInText(text)` | The person a scanned text names: a key, a `nostr:` link, or a web link that has one in it |
| `matchRank(query, pubkey, profile?)`, `rankPeople(query, pubkeys, profiles)`, `mergePeople(...lists)` | How well a person matches; matching people best first; lists as one, each person once |

`sources` (`PeopleSources`): `known` (pubkeys listed first), `self` (whose follows; default the signed-in user if the app knows them, `knownPublicKey()` of `@stufftr/signer`), `relays` (for the follow list and profiles), `searchRelays`, `limit`, `waitMs`.

Few relays search profiles (NIP-50), so `DEFAULT_SEARCH_RELAYS` (`wss://relay.nostr.band`, `wss://search.nos.today`) can be replaced per field with `metadata.searchRelays`.
Pasting an `npub` works without search.

### Mentions

Attached to a text field (`attachTo: 'content'`), the field gives `@` mentions: typing `@` and a name suggests people (`textareaCompletion` with `findPeople`: those the user follows first, then found by name, each with `personDetail`).
Names of up to three words work (`@juraj kar`).
The picked one shows in the field as `@Name` and is published as `nostr:npub…` (NIP-27), which clients show as the person's name.
Its `enrichFormData` adds the people mentioned in the text to the field, so they get `p` tags.
The standard kind 1 post manifest has such a field (`mentions`, hidden in the view: the text shows them).

| Export                                 | Does                                                        |
| -------------------------------------- | ----------------------------------------------------------- |
| `mentionsIn(text)`                     | The people in a text's `nostr:npub…` / `nostr:nprofile…`    |
| `mentionCompletion(pubkey, profile)`   | A suggestion: the profile's name, inserting `nostr:npub…`   |

Manifest keys are in [Manifest reference](https://stufftr.org/kit/docs/reference/manifest#component-props).

### A person on a page

`import '@stufftr/plugin-profile/components'` registers these components for manifests; each loads when one is placed (`/web/person`, `/web/follow` and `/web/person-scan` define them at once, `/react` has them too).
`person` is an `npub`, `nprofile` or hex key.

- `<str-person>` (`StrPerson`): a person's card: picture, name, NIP-05 address (not checked), website, what they say of themselves, Follow, their QR code and "Copy the public key", and plugins' buttons (actions at `person:card`), e.g. Zap of `@stufftr/plugin-payment`. Without `person` it shows the signed-in user. `chat-link` (`chatLink`) adds "Start chat": the address that opens a chat, `{npub}` for the person, e.g. `#chat={npub}`. Parts: `avatar`, `title`, `text`, `link`, `button`, `error`.
- `<str-follow>` (`StrFollow`): Follow, or Following, which a click undoes. Nothing shows for the user themselves. Parts: `button`, `error`.
- `<str-person-scan>` (`StrPersonScan`): "Scan a QR code" of a person with the camera, from an image or pasted (`<str-qr-scan>` of `@stufftr/plugin-qr`), then their card. A code that names nobody is shown as text and never opened. Also takes `chat-link`. Parts: `button`, `text`.

```html
<str-person person="npub1…"></str-person>
```

Texts: `messages` (`PersonMessages`).

### People in a search box

`peopleSearch(options?)` is a search for `<str-search-box>` of `@stufftr/ui`, alone or beside others:

```ts
import { peopleSearch } from '@stufftr/plugin-profile';
import '@stufftr/ui/web/search-box';

box.searches = [peopleSearch({ known: chatPubkeys, exclude: picked })];
box.addEventListener('str-search-pick', ({ detail }) => add(detail.result.id)); // the public key
```

On focus it gives the people the user knows (`known`, then the follows of `self`, default the signed-in user), then those found by name (`searchRelays`) as each relay answers; a pasted `npub`, `nprofile` or hex key is that person.
`exclude`: pubkeys not offered; `selfLabel`: offer the user too, first, under this name (e.g. "Note to self"); `label`, `knownLabel`, `followsLabel`: its texts.

## `/web`

```ts
import '@stufftr/plugin-profile/web';
```

Defines `<str-profile-input>` and `<str-profile-view>` and registers the plugin with them.
The composer and view load it for manifests with a `StrProfile` field (`uiPlugin: 'profile'` in the post they load) once its stub is registered (`import '@stufftr/plugin-profile/stub'`, small: it loads `/web` when needed; the CDN bundle registers it).
`@stufftr/web` registers it: the kind-1 note uses it.

- `<str-profile-input>`: `.value`, `.field`.
  The picked people with a role input each (suggestions from `input.roles`), and a `<str-search-box>` with `peopleSearch` to add more.
  Dispatches `str-value-changed`.
- `<str-profile-view>`: avatars, names and roles.

Both take `messages` (`Partial<ProfileMessages>`, defaults in `DEFAULT_PROFILE_MESSAGES`) for translations.

## `/react`

- `StrProfileInput` (`<str-profile-input>`, `onChange`): The input of a `StrProfile` field
- `StrProfileView` (`<str-profile-view>`): A `StrProfile` field’s value
