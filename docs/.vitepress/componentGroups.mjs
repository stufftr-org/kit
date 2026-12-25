/**
 * The groups of the component pages (overview and sidebar), and which components read relays.
 * A component missing here goes to "Other"; `componentExamples.test.ts` of `@stufftr/cdn` checks
 * that every component of the manifest schema has an example.
 */

export const GROUPS = [
  [
    'Layout',
    [
      'StrSplit',
      'StrTabs',
      'StrMenu',
      'StrAppNav',
      'StrSection',
      'StrGrid',
      'StrDisclosure',
      'StrDrawer',
    ],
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
 * Components whose example can't be live, with the reason shown on their page. Those that read
 * public data by a filter (a feed, a gallery, an agenda, a map, a wiki page by its name) are live
 * and show what relays have; these point at one event of a made-up author, or need a host post.
 * Made-up data for them is still to come (#666).
 */
const MADE_UP = "Its example points at an event of a made-up author, which relays don't have";
const NEEDS_HOST = 'It shows the post it sits in, so it needs a published post around it';
export const CODE_ONLY = new Map([
  ['StrDashboard', MADE_UP],
  ['StrChat', MADE_UP],
  ['StrAggregate', MADE_UP],
  ['StrWikiHeader', MADE_UP],
  ['StrWikiLinks', MADE_UP],
  ['StrWikiVersions', MADE_UP],
  ['StrEvent', MADE_UP],
  ['StrListView', MADE_UP],
  ['StrArticle', MADE_UP],
  ['StrWikiSlug', NEEDS_HOST],
  ['StrEntities', NEEDS_HOST],
]);

/** The group of a component */
export const groupOf = (type) => GROUPS.find(([, types]) => types.includes(type))?.[0] ?? 'Other';
