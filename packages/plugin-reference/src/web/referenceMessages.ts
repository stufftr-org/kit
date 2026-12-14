/**
 * User-facing text of <str-reference-input>, with English defaults. Apps override any of it
 * with the component's `messages` property (e.g. translations).
 */
export interface ReferenceMessages {
  placeholder: string;
  addUrl: string;
  hint: string;
  removeUrl: string;
}

export const DEFAULT_REFERENCE_MESSAGES: ReferenceMessages = {
  placeholder: 'https://example.com',
  addUrl: 'Add URL',
  hint: 'Add external links manually. URLs found in the attached field are also extracted automatically.',
  removeUrl: 'Remove URL',
};
