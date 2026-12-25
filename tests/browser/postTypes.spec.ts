/**
 * #755: every example post type of the manifest creator through compose, publish, read and edit,
 * signed in with a test key, publishing to the local relay only. The unit tests check the parts
 * separately; this goes through them together, as #744, #747 and #748 slipped between them.
 *
 * The post types come from the creator's examples (`EXAMPLE_KEYS`), so a new one is covered by
 * itself. Sample values come from each type's fields (`sampleValues`).
 */
import type { Locator, Page } from '@playwright/test';
import { type Creator, openCreator } from './support/creator';
import { expect, itemOf, test } from './support/fixtures';
import type { RelayEvent } from './support/localRelay';
import {
  type DrawnType,
  drawnType,
  EXAMPLE_KEYS,
  eventProblems,
  expectedKinds,
  type Field,
  type Format,
  openExampleKey,
  sampleValues,
  splitPublished,
  uniqueEvents,
} from './support/postTypes';

/**
 * Post types that fail a step for a known bug: the test is expected to fail until it's fixed (then
 * Playwright says so, and the line goes)
 */
const KNOWN: Record<string, string> = {
  'wiki-beer-entity': '#747: an empty kind 1 note is published next to the wiki page',
  'wiki-brewery-entity': '#830: saving an edit is refused, no field marked',
  'wiki-venue-entity': '#830: saving an edit is refused, no field marked',
  'wiki-beer-venue-entity': '#830: saving an edit is refused, no field marked',
  'wiki-beer-review': '#831: saving an edit is refused, the venues get the beer’s `a` tag',
};

/**
 * One browser is enough for what's checked here (#742's other projects see the same code); CI runs
 * this project on every pull request (`ci.yml`, job `browser`)
 */
const PROJECT = 'chromium-desktop-light';

test.beforeEach(() => {
  test.skip(test.info().project.name !== PROJECT, `runs in ${PROJECT} only`);
});

/** The post type's own post, inside the preview's <str-render> */
const innerPost = (post: Locator): Locator =>
  post.locator('str-render').locator('str-post').first();

const selectable = (type: DrawnType): (Format | undefined)[] => {
  const formats = type.formats.filter((format) => format.userSelectable);
  return formats.length > 0 ? formats : [undefined];
};

/** Picks a format in "Publish as", when the post offers a choice */
async function pickFormat(post: Locator, format: Format | undefined): Promise<void> {
  const group = post.getByRole('group', { name: 'Publish as' });
  if (!format || (await group.count()) === 0) return;
  await group.getByRole('button', { name: format.label, exact: true }).click();
}

/** The kinds each field frame is given (the ones its input is drawn for) */
const frameKinds = (post: Locator): Promise<number[][]> =>
  post.evaluate((el) => {
    const render = el.shadowRoot?.querySelector('str-render');
    return [...(render?.shadowRoot?.querySelectorAll('str-field-frame') ?? [])].map(
      (frame) => (frame as unknown as { _at?: { activeKinds?: number[] } })._at?.activeKinds ?? []
    );
  });

const setValues = (post: Locator, values: Record<string, unknown>): Promise<void> =>
  post.evaluate((el, v) => {
    (el as HTMLElement & { values?: unknown }).values = v;
  }, values);

/** Required fields the test has no sample value for */
const unfilled = (fields: Field[], values: Record<string, unknown>): string[] =>
  fields.filter((f) => f.required && !(f.id in values)).map((f) => `${f.id} (${f.type})`);

/** Clicks Publish, through "Publish anyway", and waits for the post to say it is published */
async function publish(page: Page, post: Locator): Promise<void> {
  const inner = innerPost(post);
  await inner.getByRole('button', { name: 'Publish', exact: true }).first().click();
  await page
    .getByRole('button', { name: 'Publish anyway' })
    .click({ timeout: 2000 })
    .catch(() => undefined);
  const said = inner
    .getByRole('status')
    .filter({ hasText: /Published\.|Done!|Check the marked fields|Not published/ })
    .first();
  await expect(said).toBeVisible({ timeout: 20_000 });
  await expect(said, 'the post says it is published').toContainText(/Published\.|Done!/);
}

/** Events the account wrote after `before` (ids), once each, oldest first */
const newEvents = (events: RelayEvent[], pubkey: string, before: Set<string>): RelayEvent[] =>
  uniqueEvents(events)
    .filter((e) => e.pubkey === pubkey && !before.has(e.id))
    .sort((a, b) => a.created_at - b.created_at);

/** Whether a reply names a post or its author: `e`/`p` (kind 1), or NIP-22's root `E`/`P` */
const namesPost = (event: RelayEvent | undefined, tag: 'e' | 'p', value: string): boolean =>
  !!event?.tags.some((t) => (t[0] === tag || t[0] === tag.toUpperCase()) && t[1] === value);

const isAddressable = (kind: number): boolean => kind >= 30000 && kind < 40000;
const dOf = (event: RelayEvent): string | undefined => event.tags.find((t) => t[0] === 'd')?.[1];

/**
 * The preview's feed of published events: the first under its heading (a wiki page draws feeds of
 * its own inside its card)
 */
const publishedFeed = (creator: Creator): Locator =>
  creator.preview
    .locator('div')
    .filter({ has: creator.page.getByRole('heading', { name: 'Feed (Published events)' }) })
    .filter({ has: creator.page.locator('str-post-feed') })
    .last()
    .locator('str-post-feed')
    .first();

/** Components whose input shows the value as it is (an identifier's drops its prefix) */
const PLAIN_TEXT = ['StrText', 'StrTextarea'];

const texts = (fields: Field[], values: Record<string, unknown>): Field[] =>
  fields.filter((f) => PLAIN_TEXT.includes(f.component) && typeof values[f.id] === 'string');

/** The field to edit: a text field, not required where there is one (a wiki's name names its page) */
const fieldToEdit = (fields: Field[], values: Record<string, unknown>): Field | undefined =>
  texts(fields, values).find((f) => !f.required) ?? texts(fields, values)[0];

/** A text the post's card shows to find it by: a required one (a wiki page's name) */
const cardText = (fields: Field[], values: Record<string, unknown>): string | undefined => {
  const field = texts(fields, values).find((f) => f.required) ?? texts(fields, values)[0];
  return field ? (values[field.id] as string) : undefined;
};

/** Fills the edit form's box that holds `value` */
async function replaceValue(scope: Locator, value: string, next: string): Promise<void> {
  const boxes = scope.locator('input, textarea');
  await expect
    .poll(() =>
      boxes.evaluateAll((bs, v) => bs.some((b) => (b as HTMLInputElement).value === v), value)
    )
    .toBe(true);
  const at = await boxes.evaluateAll(
    (bs, v) => bs.findIndex((b) => (b as HTMLInputElement).value === v),
    value
  );
  await boxes.nth(at).fill(next);
}

test('the test covers every example of the picker', async ({ page }) => {
  await openCreator(page);
  const options = await page
    .getByRole('combobox', { name: 'Example' })
    .locator('option')
    .evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value).filter(Boolean));
  expect(EXAMPLE_KEYS).toEqual(options);
});

for (const key of EXAMPLE_KEYS) {
  test(`${key}: compose, publish, read and edit`, async ({
    page,
    signIn,
    keys,
    relay,
    secondPage,
    shot,
  }) => {
    test.setTimeout(240_000);
    if (KNOWN[key]) test.fail(true, KNOWN[key]);
    await signIn(keys.a);
    let creator = await openCreator(page, { testMode: false });
    let post = await openExampleKey(creator, key);
    const type = await drawnType(post);
    const formats = selectable(type);

    await test.step('Open the empty form and choose each format: the fields follow (#744)', async () => {
      for (const format of formats) {
        await pickFormat(post, format);
        if (!format) continue;
        await expect
          .poll(() => frameKinds(post), { message: `fields' kinds with “${format.label}”` })
          .toEqual(Array.from({ length: type.fields.length }, () => format.kinds));
      }
    });

    let published: RelayEvent[] = [];
    let values: Record<string, unknown> = {};
    for (const [index, format] of formats.entries()) {
      await test.step(`Publish sample values${format ? ` as “${format.label}”` : ''}: the expected kinds and tags (#747)`, async () => {
        if (index > 0) {
          creator = await openCreator(page, { testMode: false });
          post = await openExampleKey(creator, key);
        }
        const sample = sampleValues(type.fields, format);
        expect(unfilled(type.fields, sample), 'required fields without a sample value').toEqual([]);
        await setValues(post, sample);
        await pickFormat(post, format);
        const before = new Set(relay.events().map((e) => e.id));
        await publish(page, post);
        const kinds = expectedKinds(type, format);
        // The last event is written last: wait until the post's kinds are all there
        await expect
          .poll(() => {
            const events = newEvents(relay.events(), keys.a.pubkey, before);
            const { post: posted } = splitPublished(events, kinds, type.fields, sample);
            return format ? [...new Set(posted.map((e) => e.kind))].sort() : posted.length > 0;
          })
          .toEqual(format ? [...kinds].sort() : true);
        const events = newEvents(relay.events(), keys.a.pubkey, before);
        const split = splitPublished(events, kinds, type.fields, sample);
        expect
          .soft(
            split.other.map((e) => `kind ${e.kind}: ${JSON.stringify(e.content.slice(0, 60))}`),
            `nothing but kinds ${kinds.join(', ')} and their linked pages`
          )
          .toEqual([]);
        expect
          .soft(split.post.length, 'one event of each kind')
          .toBe(new Set(split.post.map((e) => e.kind)).size);
        for (const event of split.post) {
          expect.soft(eventProblems(event, type.fields, sample), `kind ${event.kind}`).toEqual([]);
        }
        if (index === 0) {
          published = split.post;
          values = sample;
        }
      });
    }

    const editField = fieldToEdit(type.fields, values);
    const editValue = editField ? (values[editField.id] as string) : undefined;
    const findBy = cardText(type.fields, values);
    if (!editField || !editValue || !findBy) {
      test
        .info()
        .annotations.push({ type: 'not checked', description: 'no text field to read and edit' });
      return;
    }
    const feed = publishedFeed(creator);

    await test.step('Read the published event: every value shows', async () => {
      creator = await openCreator(page, { testMode: false });
      post = await openExampleKey(creator, key);
      const card = itemOf(feed, findBy);
      await expect(card).toBeVisible({ timeout: 15_000 });
      // In the feed: it shows this test's posts only (a new account, an empty relay)
      for (const field of texts(type.fields, values)) {
        const value = values[field.id] as string;
        const id = field.id;
        await expect
          .soft(feed.getByText(value).filter({ visible: true }).first(), `${id} shows`)
          .toBeVisible();
      }
      await card.scrollIntoViewIfNeeded();
      await shot(`${key} read`);
    });

    const changed = `${editValue} changed`;
    const original = published[0];
    let edited: RelayEvent | undefined;
    await test.step(`Edit it, change “${editField.id}”, save: the same kind, only that value changed`, async () => {
      const before = new Set(relay.events().map((e) => e.id));
      const card = itemOf(feed, editField.required ? editValue : findBy);
      await card.getByRole('button', { name: 'Edit', exact: true }).first().click();
      await replaceValue(feed, editValue, changed);
      await feed
        .getByRole('button', { name: /Save changes/ })
        .first()
        .click();
      await expect
        .poll(() => newEvents(relay.events(), keys.a.pubkey, before).length)
        .toBeGreaterThan(0);
      const events = newEvents(relay.events(), keys.a.pubkey, before);
      expect(original, 'the published post').toBeDefined();
      if (!original) return;
      if (isAddressable(original.kind)) {
        // A new version of the same address
        edited = events.find((e) => e.kind === original.kind && dOf(e) === dOf(original));
        expect(edited, `a new version (kind ${original.kind}, same d)`).toBeDefined();
        expect.soft(events.length, 'one event').toBe(1);
        if (!edited) return;
        const names = (event: RelayEvent) => [...new Set(event.tags.map((t) => t[0]))].sort();
        expect.soft(names(edited), 'no tag lost').toEqual(expect.arrayContaining(names(original)));
        // Tags other than the changed field's and `alt` are the same
        const mapped = new Set(
          editField.mapTo.filter((m) => m.kind === original.kind).map((m) => m.tagName)
        );
        const kept = (event: RelayEvent) =>
          event.tags
            .filter((t) => !mapped.has(t[0]) && t[0] !== 'alt')
            .map((t) => t.join('\u0000'));
        expect.soft(kept(edited), 'only that value changed').toEqual(kept(original));
        const inContent = editField.mapTo.some(
          (m) => m.kind === original.kind && m.target !== 'tag'
        );
        if (!inContent) expect.soft(edited.content, 'content unchanged').toBe(original.content);
        expect.soft(JSON.stringify(edited), 'the new value').toContain(changed);
      } else {
        // An update comment: a reply naming the one field changed
        expect.soft(events.map((e) => e.content)).toEqual([`update:${editField.id}:${changed}`]);
        expect.soft(namesPost(events[0], 'e', original.id), 'replying to the post').toBe(true);
        edited = original;
      }
      await shot(`${key} edited`);
    });

    await test.step('Somebody else edits: it goes out as a suggestion', async () => {
      const shown = edited ?? original;
      expect(shown, 'the post to show').toBeDefined();
      if (!shown) return;
      const pageB = await secondPage();
      await signIn(keys.b, pageB.context());
      const creatorB = await openCreator(pageB, { testMode: false });
      await openExampleKey(creatorB, key);
      // The creator's feed lists one's own posts: B is shown A's post as an app shows one
      await creatorB.preview.evaluate((el, event) => {
        const theirs = document.createElement('str-post');
        theirs.id = 'theirs';
        Object.assign(theirs, { mode: 'view', event, editable: true });
        el.prepend(theirs);
      }, shown);
      const theirs = pageB.locator('#theirs');
      const current = isAddressable(shown.kind) ? changed : editValue;
      await expect(theirs.getByText(findBy).filter({ visible: true }).first()).toBeVisible({
        timeout: 15_000,
      });
      const before = new Set(relay.events().map((e) => e.id));
      await theirs.getByRole('button', { name: 'Edit', exact: true }).first().click();
      await replaceValue(theirs, current, `${editValue} by B`);
      await theirs
        .getByRole('button', { name: /Save changes|Suggest/ })
        .first()
        .click();
      await expect
        .poll(() => newEvents(relay.events(), keys.b.pubkey, before).length)
        .toBeGreaterThan(0);
      const byB = newEvents(relay.events(), keys.b.pubkey, before);
      const own = byB.filter((e) => e.kind === shown.kind && !e.content.startsWith('update:'));
      expect.soft(own, 'no post of its own').toEqual([]);
      for (const event of byB) {
        expect.soft(event.content, 'an update comment').toMatch(/^update:/);
        expect.soft(namesPost(event, 'p', keys.a.pubkey), 'replying to the author').toBe(true);
      }
      await shot(`${key} suggestion`, pageB);
    });
  });
}

test('A post type whose parent is missing says so and publishes no empty post (#748)', async ({
  page,
  signIn,
  keys,
  relay,
  shot,
}) => {
  test.fail(true, '#748: nothing says the parent is missing, and an empty post can be published');
  await signIn(keys.a);
  const creator = await openCreator(page, { testMode: false });
  // Coffee-in-Cafe extends venue-review-v1 by its address: here an account's that has none
  const post = await openExampleKey(creator, 'coffee-in-cafe');
  await post.evaluate((el, missing) => {
    const host = el as HTMLElement & { manifest?: Record<string, unknown> };
    host.manifest = { ...host.manifest, extends: missing };
  }, `30078:${keys.b.pubkey}:stufftr:venue-review-v1`);
  await expect.poll(async () => (await drawnType(post)).fields.length).toBeGreaterThan(0);
  // Nothing filled in, as #748 found it; whether a filled-in form may publish is open there
  const before = new Set(relay.events().map((e) => e.id));
  await innerPost(post).getByRole('button', { name: 'Publish', exact: true }).first().click();
  await page
    .getByRole('button', { name: 'Publish anyway' })
    .click({ timeout: 2000 })
    .catch(() => undefined);
  await expect
    .soft(
      post.getByText(/not found|couldn.t (be )?(found|loaded)|missing/i).first(),
      'says the parent is missing'
    )
    .toBeVisible({ timeout: 5000 });
  await shot('parent missing');
  expect(newEvents(relay.events(), keys.a.pubkey, before), 'no post published').toEqual([]);
});
