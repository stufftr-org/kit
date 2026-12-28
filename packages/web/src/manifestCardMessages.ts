/** User-facing text of <str-manifest-card>, with English defaults. Apps override any of it */
export interface ManifestCardMessages {
  page: string;
  postType: string;
  /** Published, and not read yet */
  manifest: string;
  untitled: string;
  writtenBy: (name: string) => string;
  open: string;
}

export const DEFAULT_MANIFEST_CARD_MESSAGES: ManifestCardMessages = {
  page: 'Page',
  postType: 'Post type',
  manifest: 'Manifest',
  untitled: 'Untitled',
  writtenBy: (name) => `Written by ${name}`,
  open: 'Open',
};
