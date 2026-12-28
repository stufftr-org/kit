/**
 * #729 "Publishing manifests (#701)", in the manifest creator, signed in. Test mode for all but
 * "Yours again", which publishes for real: to the local relay only.
 */
import {
  editAs,
  jsonBox,
  listTab,
  openCreator,
  openExample,
  publishManifest,
} from './support/creator';
import { expect, itemOf, notTestable, test } from './support/fixtures';
import { exampleManifest, seedManifest } from './support/seed';

/** #729's page with a form inside */
const PAGE_WITH_FORM = {
  $schema: 'stufftr:manifest@0.1.0',
  id: 'test-page',
  version: '0.1.0',
  metadata: { name: 'Test page' },
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'page',
        elements: {
          page: { type: 'StrSection', props: { label: 'Test page' }, children: ['note'] },
          note: { type: 'StrPost', props: {}, children: ['text'] },
          text: {
            type: 'StrTextarea',
            props: {
              label: 'Text',
              schema: { type: 'string' },
              mapTo: [{ kind: 1, target: 'content' }],
            },
          },
        },
      },
    },
  ],
};

test('Publishing manifests: New', async ({ page, signIn, keys, shot }) => {
  await signIn(keys.a);
  const creator = await openCreator(page);
  await openExample(creator, 'Venue Review');
  await creator.editor.getByRole('textbox', { name: 'Id id' }).fill(`never-used-${Date.now()}`);
  await creator.editor.getByRole('textbox', { name: 'Id id' }).press('Tab');
  await expect(creator.publishLine).toHaveText('Publishes a new post type');
  await creator.publishLine.scrollIntoViewIfNeeded();
  await shot('new');
});

test('Publishing manifests: Yours again', async ({ page, signIn, keys, relay, shot }) => {
  await signIn(keys.a);
  // Test mode off: published for real, to the local relay
  const creator = await openCreator(page, { testMode: false });
  await openExample(creator, 'Blog Post');
  await publishManifest(creator);
  await expect.poll(() => relay.events().filter((e) => e.kind === 30078).length).toBeGreaterThan(0);

  const mine = await listTab(creator, 'Mine');
  await itemOf(mine, 'Blog Post').getByRole('button', { name: 'Edit' }).click();
  await expect(creator.publishLine).toHaveText(/“Blog Post” is already published as it is/);
  // The line is drawn again as the editor settles: scroll to it once it's there to stay
  await expect(async () => creator.publishLine.scrollIntoViewIfNeeded({ timeout: 1_000 })).toPass();
  await shot('unchanged');

  await creator.editor.getByRole('textbox', { name: 'description', exact: true }).fill('Changed');
  await creator.editor.getByRole('textbox', { name: 'description', exact: true }).press('Tab');
  await expect(creator.publishLine).toHaveText(/Replaces your post type “Blog Post”/);
  await shot('changed');
});

test("Publishing manifests: Someone else's", async ({ page, signIn, keys, relay, shot }) => {
  seedManifest(relay, keys.b, exampleManifest('cafeReviewV1.json'));
  await signIn(keys.a);
  const creator = await openCreator(page);
  // Signed in as far as the app knows: it learns who from the signer, at the first signing
  await publishManifest(creator);
  await expect(page.locator('header').getByText(/1 test event/)).toBeVisible();
  const all = await listTab(creator, 'Everyone’s');
  await itemOf(all, 'Cafe Review').getByRole('button', { name: 'Edit' }).click();
  await expect(creator.publishLine).toHaveText(
    /Publishes your own post type that extends “Cafe Review”/
  );
  await creator.publishLine.scrollIntoViewIfNeeded();
  await shot('extends theirs');
});

test('Publishing manifests: A form inside a page', async ({ page, signIn, keys, shot }) => {
  await signIn(keys.a);
  const creator = await openCreator(page);
  await editAs(creator, 'JSON');
  await jsonBox(creator).fill(JSON.stringify(PAGE_WITH_FORM, null, 2));
  await editAs(creator, 'Form');
  await expect(creator.editor.getByRole('textbox', { name: 'Id id' })).toHaveValue('test-page');

  const part = creator.editor.getByRole('button', { name: /Publish “note” as its own post type/ });
  await expect(part).toBeVisible();
  await part.scrollIntoViewIfNeeded();
  await shot('button');
  await part.click();
  await page
    .getByRole('button', { name: 'Publish anyway' })
    .click({ timeout: 3000 })
    .catch(() => undefined);
  await expect(creator.editor.getByText(/is published; the page now names it/)).toBeVisible();

  // The page's JSON names the form by postType
  await editAs(creator, 'JSON');
  await expect(jsonBox(creator)).toHaveValue(/"postType"/);
  await shot('page names it');
});

test('A post type offers no "Publish … as its own post type"', async ({ page, shot }) => {
  // Found while testing #729: the button is for a form inside a page; a post type's root is
  // the post itself (`inlinePostTypes` of @stufftr/manifest counts the root StrPost too)
  const creator = await openCreator(page);
  await openExample(creator, 'Location Review');
  await expect(creator.tree.getByRole('treeitem', { name: /^review \(/ })).toBeVisible();
  const part = creator.editor.getByRole('button', { name: /as its own post type/ });
  await part
    .first()
    .scrollIntoViewIfNeeded({ timeout: 2000 })
    .catch(() => undefined);
  await shot('editor');
  await expect(part).toHaveCount(0);
});

test('Right after the merge: publish the converted manifests your posts use', () => {
  notTestable(
    'Needs the real account and real relays (test mode off, publishing venue-review-v1 under your key); ' +
      'these tests never publish to real relays'
  );
});
