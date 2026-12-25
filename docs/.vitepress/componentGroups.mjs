/**
 * The groups of the component pages (overview and sidebar), and which components read relays.
 * A component missing here goes to "Other"; `componentExamples.test.ts` of `@stufftr/cdn` checks
 * that every component of the manifest schema has an example.
 */

export const GROUPS = [
  [
    'Layout',
    ['StrSplit', 'StrTabs', 'StrMenu', 'StrSection', 'StrGrid', 'StrDisclosure', 'StrDrawer'],
  ],
  ['Controls', ['StrButton', 'StrCombo', 'StrDatePicker', 'StrThemeEditor']],
  ['Posts and lists', ['StrPost', 'StrDashboard', 'StrAggregate', 'StrFeed', 'StrGallery']],
  [
    'Fields',
    [
      'StrText',
      'StrTextarea',
      'StrNumber',
      'StrSelect',
      'StrCheckbox',
      'StrStars',
      'StrMarkdown',
      'StrHashtag',
      'StrIdentifier',
      'StrDate',
      'StrGeo',
      'StrVenue',
      'StrLinks',
      'StrMedia',
      'StrReference',
      'StrProfile',
      'StrPayment',
      'StrQr',
      'StrGroup',
      'StrEntity',
      'StrList',
      'StrSpec',
    ],
  ],
  [
    'Wiki',
    [
      'StrWikiPage',
      'StrWikiHeader',
      'StrWikiArticle',
      'StrWikiInfobox',
      'StrWikiLinks',
      'StrWikiVersions',
      'StrWikiSlug',
      'StrEntities',
    ],
  ],
  ['Calendar', ['StrAgenda', 'StrEvent']],
  ['Chat', ['StrChatPanel', 'StrChat']],
  ['Map', ['StrMap', 'StrMapSettings']],
  ["The reader's device", ['StrPostLocal']],
  ['Lists and articles', ['StrListView', 'StrArticle']],
];

/**
 * Components whose example reads events by address: they read the sample events signed for the
 * docs (`sampleEvents.mjs`, whose author the examples name) instead of relays
 */
export const READS_SAMPLES = new Set([
  'StrDashboard',
  'StrAggregate',
  'StrWikiHeader',
  'StrWikiLinks',
  'StrWikiVersions',
  'StrEvent',
  'StrListView',
  'StrArticle',
]);

/**
 * Components whose example can't be live, with the reason shown on their page. Those that read
 * public data by a filter (a feed, a gallery, an agenda, a map, a wiki page by its name) are live
 * and show what relays have.
 */
const MADE_UP = "Its example points at an event of a made-up author, which relays don't have";
const NEEDS_HOST = 'It shows the post it sits in, so it needs a published post around it';
export const CODE_ONLY = new Map([
  ['StrChat', MADE_UP],
  ['StrWikiSlug', NEEDS_HOST],
  ['StrEntities', NEEDS_HOST],
]);

/** The group of a component */
export const groupOf = (type) => GROUPS.find(([, types]) => types.includes(type))?.[0] ?? 'Other';
