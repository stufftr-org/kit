/** The gigs example: a gig's life in the app, published for real to the local relay only */
import type { Locator, Page } from '@playwright/test';
import { editInMenu, menuItem, openMenu } from './support/demo';
import { expect, test } from './support/fixtures';
import type { RelayEvent } from './support/localRelay';
import { exampleManifest, seedEvent, seedManifest } from './support/seed';

const TIMED = 31923;

/** The gigs app at `hash`, publishing (its test mode is on by default) */
const openGigs = async (page: Page, hash: string): Promise<void> => {
  await page.addInitScript(() => localStorage.setItem('gigs:test-mode', '0'));
  await page.goto(`/examples/gigs/${hash}`);
};

const tagOf = (event: RelayEvent | undefined, name: string): string | undefined =>
  event?.tags.find(([tag]) => tag === name)?.[1];

test('A gig without performers can be edited and saved (#750)', async ({
  page,
  signIn,
  keys,
  relay,
  shot,
}) => {
  await signIn(keys.a);
  const start = Math.floor(Date.now() / 1000) + 86_400;
  seedEvent(relay, keys.a, {
    kind: TIMED,
    created_at: start - 2 * 86_400,
    content: 'Doors at eight.',
    tags: [
      ['d', 'no-performers'],
      ['title', 'Gig A'],
      ['start', String(start)],
      ['start_tzid', 'Europe/Prague'],
      ['D', String(Math.floor(start / 86_400))],
      ['l', 'gigs-gig-v1', 'stufftr'],
      ['L', 'stufftr'],
    ],
  });
  await openGigs(page, `#/event/${TIMED}:${keys.a.pubkey}:no-performers`);
  await editInMenu(page.locator('str-post-card').first());
  const form = page.locator('.view-inline-composer');
  await form.getByRole('textbox', { name: 'Title' }).fill('Gig B');
  await form.getByRole('button', { name: 'Publish the changes' }).click();
  const newest = () =>
    relay
      .events()
      .filter((event) => event.kind === TIMED)
      .sort((a, b) => b.created_at - a.created_at)[0];
  await expect.poll(() => tagOf(newest(), 'title')).toBe('Gig B');
  expect(newest()?.content).toBe('Doors at eight.');
  await shot('edited');
});

const vevent = (uid: string, title: string, day: string, more = ''): string =>
  `BEGIN:VEVENT\r\nUID:${uid}\r\nSUMMARY:${title}\r\nDTSTART;VALUE=DATE:${day}\r\nLOCATION:Subzero\r\n${more}END:VEVENT\r\n`;

const date = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
const day = date.replaceAll('-', '');

const allDay = (d: string, title: string) => ({
  kind: 31922,
  created_at: Math.floor(Date.now() / 1000) - 60,
  content: '',
  tags: [
    ['d', d],
    ['title', title],
    ['start', date],
    ['location', 'Subzero'],
    ['D', String(Math.floor(Date.parse(date) / 86_400_000))],
  ],
});

const pickFile = (importer: Locator, entries: string[]): Promise<void> =>
  importer
    .locator('str-drop-zone')
    .first()
    .locator('input')
    .setInputFiles({
      name: 'events.ics',
      mimeType: 'text/calendar',
      buffer: Buffer.from(`BEGIN:VCALENDAR\r\n${entries.join('')}END:VCALENDAR`),
    });

test('Importing a calendar file: publish, add, and take over changes (#775, #745)', async ({
  page,
  signIn,
  keys,
  relay,
  shot,
}) => {
  await signIn(keys.a);
  seedEvent(relay, keys.b, allDay('theirs', 'Slayer tribute'));
  await openGigs(page, '#/import');
  const importer = page.locator('str-calendar-import');
  const pick = (entries: string[]) => pickFile(importer, entries);
  await pick([
    vevent('1', 'Kreator', day),
    vevent('2', 'Slayer tribute night', day),
    vevent('3', 'Doctor', day, 'CLASS:PRIVATE\r\n'),
    vevent('4', 'Sodom', '20200101'),
  ]);
  const row = (title: string) => importer.locator('.agenda-row').filter({ hasText: title });
  await expect(row('Kreator')).toContainText('New');
  await expect(row('Slayer')).toContainText('By others');
  await expect(importer).not.toContainText('Doctor');

  await row('Slayer').getByRole('button').click();
  await expect(importer.locator('str-import-entry')).toContainText('The file says something else');
  await shot('opened');

  // One new, one there already: an action publishes the first and adds both, with an answer
  await row('Kreator').getByRole('checkbox').check();
  await row('Slayer').getByRole('checkbox').check();
  await importer.getByRole('button', { name: 'Publish and add to…' }).click();
  await importer.getByLabel('New calendar').fill('Metal');
  await importer.getByRole('button', { name: 'Add', exact: true }).click();
  await importer.getByLabel('Your answer').selectOption({ label: 'Maybe' });
  await shot('action');
  await importer.getByRole('button', { name: /^Go on with 2 events/ }).click();
  await expect(importer).toContainText('2 events done.');
  // Each relay has its copy
  const mine = (kind: number) => [
    ...new Map(
      relay
        .events()
        .filter((event) => event.kind === kind && event.pubkey === keys.a.pubkey)
        .map((event) => [event.id, event])
    ).values(),
  ];
  expect(mine(31922).map((event) => tagOf(event, 'd'))).toEqual(['ics:1']);
  expect(mine(31925).map((event) => tagOf(event, 'status'))).toEqual(['tentative', 'tentative']);
  const calendar = mine(31924).sort((a, b) => b.created_at - a.created_at)[0];
  expect(calendar?.tags.filter(([name]) => name === 'a').map(([, value]) => value)).toEqual([
    `31922:${keys.a.pubkey}:ics:1`,
    `31922:${keys.b.pubkey}:theirs`,
  ]);
  await shot('done');

  // The same file later, one title changed: only that is taken over
  await page.reload();
  await pick([vevent('1', 'Kreator and Destruction', day)]);
  await expect(row('Kreator')).toContainText('Changed');
  await row('Kreator').getByRole('checkbox').check();
  await importer.getByRole('button', { name: 'Publish 1' }).click();
  await expect(importer).toContainText('1 event done.');
  const newest = mine(31922).sort((a, b) => b.created_at - a.created_at)[0];
  expect(tagOf(newest, 'title')).toBe('Kreator and Destruction');
  expect(tagOf(newest, 'd')).toBe('ics:1');

  // A second one opened in the form leaves the page standing (#745)
  for (const title of ['Overkill', 'Exodus']) {
    await pick([vevent(title, title, day)]);
    await row(title).getByRole('button').click();
    await importer.getByRole('button', { name: 'Open in the form' }).click();
    const form = importer.locator('str-dialog str-post').first();
    await expect(form.getByRole('textbox', { name: 'Title' })).toHaveValue(title);
    if (title === 'Exodus') await shot('form');
    await importer.getByRole('button', { name: 'Close' }).first().click();
    await expect(form).toBeHidden();
  }
});

test('Import links and actions are kept, and changes suggested to others (#775)', async ({
  page,
  signIn,
  keys,
  relay,
  shot,
}) => {
  await signIn(keys.a);
  seedEvent(relay, keys.b, allDay('theirs', 'Slayer tribute'));
  await openGigs(page, '#/import');
  const importer = page.locator('str-calendar-import');
  await importer.getByRole('button', { name: 'Save a link' }).click();
  await importer.getByLabel('Name').fill('Facebook');
  await importer.getByLabel('Link to the .ics file').fill('webcal://calendar.example/a.ics?key=1');
  await importer.getByRole('button', { name: 'Save', exact: true }).click();
  // Kept for the user's own devices, so nothing is asked
  const link = importer.getByRole('link', { name: 'Facebook' });
  await expect(link).toHaveAttribute('href', 'https://calendar.example/a.ics?key=1');
  await shot('kept');

  await pickFile(importer, [vevent('1', 'Slayer tribute night', day), vevent('2', 'Sodom', day)]);
  const row = (title: string) => importer.locator('.agenda-row').filter({ hasText: title });
  await row('Slayer').getByRole('button').click();
  await importer.getByRole('checkbox', { name: /^Title/ }).check();
  await importer.getByRole('button', { name: 'Suggest the changes' }).click();
  await expect(row('Slayer')).toContainText('Suggested');
  const comment = relay.events().find((event) => event.kind === 1111);
  expect(comment?.content).toBe('update:title:Slayer tribute night');

  await row('Sodom').getByRole('checkbox').check();
  await importer.getByRole('button', { name: 'Publish and add to…' }).click();
  await importer.getByLabel('Your answer').selectOption({ label: 'Going' });
  await importer.getByLabel('Name, to keep it as a button').fill('Going there');
  await importer.getByRole('button', { name: 'Go on with 1 event' }).click();
  await expect(importer).toContainText('1 event done.');

  await page.reload();
  await expect(link).toBeVisible();
  await pickFile(importer, [vevent('3', 'Overkill', day)]);
  await row('Overkill').getByRole('checkbox').check();
  await importer.getByRole('button', { name: 'Going there', exact: true }).click();
  await expect(importer).toContainText('1 event done.');
  expect(JSON.stringify(relay.events())).not.toContain('calendar.example');
});

test('A city shows the gigs around it, not those of its map cell (#675)', async ({
  page,
  signIn,
  keys,
  relay,
  shot,
}) => {
  await signIn(keys.a);
  const at = (title: string, geohash: string) => {
    const event = allDay(title.toLowerCase(), title);
    const areas = [2, 3, 4, 5, 6].map((length) => ['g', geohash.slice(0, length)]);
    seedEvent(relay, keys.b, { ...event, tags: [...event.tags, ...areas] });
  };
  // Prague's middle is in u2fk: Zbraslav is in the cell south of it, Nymburk is 45 km away
  at('Prague gig', 'u2fkbn');
  at('Zbraslav gig', 'u2fhr9');
  at('Nymburk gig', 'u2ftw2');
  // Without coordinates: the city is a topic, or in the location's words
  const bridged = (title: string, tags: string[][]) => {
    const event = allDay(title.toLowerCase(), title);
    const others = event.tags.filter(([name]) => name !== 'location');
    seedEvent(relay, keys.b, { ...event, tags: [...others, ...tags] });
  };
  bridged('Tagged gig', [
    ['location', 'ask a punk'],
    ['t', 'prague'],
  ]);
  bridged('Named gig', [['location', 'Subzero, Prague 3']]);
  bridged('Elsewhere gig', [
    ['location', 'OGH'],
    ['t', 'berlin'],
  ]);
  await openGigs(page, `#/?city=Prague&g=u2fkbn&from=${date}`);
  const agenda = page.locator('str-calendar-agenda');
  await expect(agenda.getByText('Prague gig')).toBeVisible();
  await expect(agenda.getByText('Zbraslav gig')).toBeVisible();
  await expect(agenda.getByText('Tagged gig')).toBeVisible();
  await expect(agenda.getByText('Named gig')).toBeVisible();
  await expect(agenda.getByText('Nymburk gig')).toBeHidden();
  await expect(agenda.getByText('Elsewhere gig')).toBeHidden();
  // Somebody else's gig can be edited where it is opened in the list too
  await agenda.locator('.agenda-row').filter({ hasText: 'Tagged gig' }).getByRole('button').click();
  await openMenu(agenda);
  await expect(menuItem(agenda, 'Suggest changes')).toBeVisible();
  await expect(menuItem(agenda, 'Download .ics')).toBeVisible();
  await shot('Prague');

  // A link with a part of the filter only isn't filled up with what was used last
  await page.goto('about:blank');
  await openGigs(page, `#/?from=${date}`);
  await expect(agenda.getByText('Nymburk gig')).toBeVisible();
});

test("An imported gig's form finds its venue and offers the venue's time (#746)", async ({
  page,
  signIn,
  keys,
  shot,
}) => {
  await signIn(keys.a);
  const found = {
    osm_type: 'node',
    osm_id: 42,
    lat: '50.0875',
    lon: '14.4213',
    display_name: 'Subzero, Praha, Česko',
    class: 'amenity',
    type: 'bar',
    category: 'amenity',
    place_rank: 30,
    address: { city: 'Praha', country: 'Česko', country_code: 'cz' },
  };
  await page.route(/nominatim.*\/search/, (route) => route.fulfill({ json: [found] }));
  await openGigs(page, '#/import');
  const importer = page.locator('str-calendar-import');
  const link = 'https://www.facebook.com/events/1/';
  await pickFile(importer, [
    vevent('1', 'Kreator', day, `URL:${link}\r\nDESCRIPTION:Doors ${link}\r\n`)
      .replace('LOCATION:Subzero', 'LOCATION:Subzero Prague')
      .replace(/DTSTART[^\r\n]*/, `DTSTART:${day}T180000Z`)
      .replace(/DTEND[^\r\n]*/, `DTEND:${day}T210000Z`),
  ]);
  await importer.locator('.agenda-row').getByRole('button').click();
  await expect(importer.getByRole('link', { name: 'Open on facebook.com' })).toHaveAttribute(
    'href',
    link
  );
  await importer.getByRole('button', { name: 'Open in the form' }).click();
  const form = importer.locator('str-dialog str-post').first();
  const when = form.locator('str-field-frame').filter({ hasText: 'When' }).first();
  // Said once: as its source, which is shown as it is filled
  await expect(form.getByRole('textbox', { name: 'Source' })).toHaveValue(link);
  await expect(form.getByRole('textbox', { name: 'Source' })).toBeVisible();
  await expect(form.getByRole('textbox', { name: 'Description' })).toHaveValue('Doors');
  const timed = when.getByRole('button', { name: 'Timed', exact: true });
  await expect(timed).toHaveAttribute('aria-pressed', 'true');
  await expect(form.getByRole('button', { name: 'Timed', exact: true })).toHaveCount(1);
  await shot('form');
  await form.getByRole('button', { name: 'Find “Subzero Prague”' }).click();
  await form.getByText('Subzero, Praha').first().click();
  await expect(when).toContainText('Europe/Prague');
  await shot('zone');
  const start = when.locator('input').first();
  const before = await start.inputValue();
  await when.getByRole('button', { name: /same moment/ }).click();
  await expect(when.getByRole('button', { name: /same moment/ })).toHaveCount(0);
  expect(await start.inputValue()).not.toBe(before);
});

for (const isAuthor of [true, false]) {
  const who = isAuthor ? 'its author' : 'somebody else';
  test(`Editing a gig as ${who} can create its venue's page (#749)`, async ({
    page,
    signIn,
    keys,
    relay,
    shot,
  }) => {
    await signIn(keys.a);
    await page.route(/nominatim|overpass/, (route) => route.fulfill({ json: [] }));
    // The type of venues' pages, published by the test's key instead of the kit's
    const type = seedManifest(relay, keys.b, exampleManifest('venueEntityV1.json'));
    await page.route(/examples\/gigs\/.*\.js$/, async (route) => {
      const response = await route.fetch();
      const body = (await response.text()).replace(/30078:\w{64}:stufftr:venue-entity-v1/g, type);
      await route.fulfill({ response, body });
    });
    const gig = allDay('no-page', 'Gig A');
    const tags = [
      ...gig.tags,
      ['g', 'u2fkbn'],
      ['i', 'osm:node:42'],
      ['l', 'gigs-gig-v1', 'stufftr'],
    ];
    const owner = isAuthor ? keys.a : keys.b;
    seedEvent(relay, owner, { ...gig, tags: [...tags, ['L', 'stufftr']] });
    await openGigs(page, `#/event/31922:${owner.pubkey}:no-page`);
    await editInMenu(page.locator('str-post-card').first());
    const form = page.locator('.view-inline-composer');
    // It is below the gig, and the menu above it
    await expect(form.locator('str-post').first()).toBeInViewport();
    await shot('opened');
    const box = form.getByRole('checkbox', { name: "Also create/update the venue's wiki page" });
    await expect(box).not.toBeChecked();
    await box.check();
    await expect(form.locator('str-venue-wiki-publish').first()).toContainText('No wiki page yet');
    await shot('form');
    const submit = isAuthor ? 'Publish the changes' : 'Suggest the changes';
    await form.getByRole('button', { name: submit }).click();
    const mine = (kind: number) =>
      relay.events().find((e) => e.kind === kind && e.pubkey === keys.a.pubkey);
    await expect.poll(() => !!mine(30818)).toBe(true);
    const address = `30818:${keys.a.pubkey}:${tagOf(mine(30818), 'd')}`;
    if (isAuthor) await expect.poll(() => tagOf(mine(31922), 'a')).toBe(address);
    else await expect.poll(() => mine(1111)?.content).toMatch(/^update:location:.*nostr:naddr1/);
  });
}
