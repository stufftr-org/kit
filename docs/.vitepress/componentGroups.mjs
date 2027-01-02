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
      'StrNotice',
    ],
  ],
  [
    'Controls',
    ['StrButton', 'StrDialogButton', 'StrCombo', 'StrSegmented', 'StrDatePicker', 'StrThemeEditor'],
  ],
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
      'StrChapterRatings',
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
  [
    'Calendar',
    ['StrAgenda', 'StrEvent', 'StrEventDuplicates', 'StrCalendarImport', 'StrCalendarSuggestions'],
  ],
  ['Chat', ['StrChatPanel', 'StrChat', 'StrAskToJoin']],
  ['People', ['StrPerson', 'StrFollow', 'StrPersonScan']],
  ['Map', ['StrMap', 'StrMapSettings']],
  ["The reader's device", ['StrPostLocal', 'StrStoreSettings', 'StrAiSettings']],
  ['Payments', ['StrZap']],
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
  'StrEventDuplicates',
  'StrCalendarSuggestions',
  'StrListView',
  'StrArticle',
  'StrWikiSlug',
  'StrEntities',
  'StrChat',
]);

/** What a sample-reading example does differently from a real page, shown under it */
export const SAMPLE_NOTES = new Map([
  [
    'StrEntities',
    'Here `links` names a sample venue page; on an entity page it is `{ "$state": "/host/event/links" }`, the links of the page viewed.',
  ],
]);

/** Components whose example can't be live, with the reason shown on their page (none now) */
export const CODE_ONLY = new Map();

/** The group of a component */
export const groupOf = (type) => GROUPS.find(([, types]) => types.includes(type))?.[0] ?? 'Other';
