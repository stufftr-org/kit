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
| `peopleMenuSearch({ label?, relays?, limit? })` | The same as a search in an app's menu (`registerMenuSearch`, `@stufftr/plugins/menu`); a result's id is the pubkey |
| `personDetail(pubkey, profile?)`, `shortNpub(pubkey)` | What tells people of the same name apart: their NIP-05 or zap address (not checked) and the start of their npub |
| `DEFAULT_SEARCH_RELAYS`, `profileName(pubkey, profile?)` | The relays searched by default; what a profile is called |

| `findPeople(query, sources?)`              | People for a query: those the user knows (`nearPeople`), then found by name; each once, at most `limit` (12) |
| `nearPeople(query, sources?)`              | Only those the user knows: `known` (e.g. the people they chat with), then their follows, each with its `relation` (`'known'`, `'follows'`); matching names first (name start, a word's start, anywhere or the NIP-05 address); nothing typed lists them all. Waits at most `waitMs` (1.5 s) for the follow list and profiles; they keep loading for the next time |
| `fetchFollows(pubkey, relays?)`, `followsOf(list)` | Whom someone follows (their newest kind 3, read once per page; at most 500); the pubkeys of a follow list |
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

## `/web`

```ts
import '@stufftr/plugin-profile/web';
```

Defines `<str-profile-input>`, `<str-profile-view>` and `<str-people-search>` and registers the plugin with them.
The composer and view load it for manifests with a `StrProfile` field (`uiPlugin: 'profile'` in the post they load) once its stub is registered (`import '@stufftr/plugin-profile/stub'`, small: it loads `/web` when needed; the CDN bundle registers it).
`@stufftr/web` registers it: the kind-1 note uses it.

- `<str-profile-input>`: `.value`, `.field`.
  The picked people with a role input each (suggestions from `input.roles`), and a `<str-people-search>` to add more.
  Dispatches `str-value-changed`.
- `<str-people-search>`: a field for finding one person, also on its own (`import '@stufftr/plugin-profile/web/people-search'`, without registering the plugin).
  On focus it lists the people the user knows (`.known`, then the follows of `self`, default the signed-in user); typing narrows them and adds people found by name (`.searchRelays`); a pasted `npub`, `nprofile` or hex key is that person.
  Each row shows the name on one line, what tells them apart (`personDetail`), and "Known" (`knownLabel`) or "Following".
  Search results show as each relay answers. ↑/↓ choose, Enter picks, Esc closes.
  `.exclude`: pubkeys not offered (those already picked); `placeholder`; `selfLabel`: offer the user too, first, under this name (e.g. "Note to self").
  Dispatches `str-person-pick` with `{ pubkey, profile? }` (`PickedPerson`), then clears itself.
  Parts: `input`, `menu`.
- `<str-profile-view>`: avatars, names and roles.

Both take `messages` (`Partial<ProfileMessages>`, defaults in `DEFAULT_PROFILE_MESSAGES`) for translations.

## `/react`

```tsx
import { StrProfileInput } from '@stufftr/plugin-profile/react';
```

The elements as React components: their properties are props, their events `on…` props, and each loads when it is first shown ([how](https://github.com/stufftr-org/kit/blob/main/packages/react/README.md#wrappers)).

| Component | Element | Does | Events |
| --- | --- | --- | --- |
| `StrProfileInput` | `<str-profile-input>` | The input of a `StrProfile` field | `onChange` |
| `StrProfileView` | `<str-profile-view>` | A `StrProfile` field’s value |  |
| `StrPeopleSearch` | `<str-people-search>` | Finds people by name, npub or address | `onPick` |
