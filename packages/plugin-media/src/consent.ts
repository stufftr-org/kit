/**
 * @stufftr/plugin-media/consent - The media field's settings the user agrees to first (#598)
 *
 * A manifest's upload servers (`uploadUrl`, `blossomServers`, `userServers: false`) send the
 * user's files elsewhere, and `keepMetadata` keeps where a photo was taken. Both are used when a
 * file is picked, so the composer asks at the field before first use (`@stufftr/plugins/consent`).
 * Unticked, uploads go to the user's own servers, and the photo's location is stripped.
 */

import type { ConsentSetting, FieldInput } from '@stufftr/plugins/types';

const servers = (input: FieldInput) => {
  const blossom = Array.isArray(input.blossomServers) ? input.blossomServers : [];
  return { uploadUrl: input.uploadUrl, blossomServers: blossom, userServers: input.userServers };
};

/** The manifest's upload servers */
export const uploadServersConsent: ConsentSetting = {
  id: 'upload-servers',
  uses: (input) => {
    const s = servers(input);
    return (
      typeof s.uploadUrl === 'string' || s.blossomServers.length > 0 || s.userServers === false
    );
  },
  beforePublish: true,
  withheld: (input) => {
    // Nothing but the manifest's servers allowed: the field can't upload anywhere
    if (input.userServers === false) return undefined;
    const { uploadUrl: _url, blossomServers: _blossom, ...rest } = input;
    return rest;
  },
  values: servers,
  messages: {
    label: 'Upload files to the servers this form names. They get your files and your IP address.',
    withheld: 'Files go to your own servers.',
    disabled: 'This form only uploads to its own servers. Tick the box above to allow that.',
  },
};

/** Keeping photos' metadata (EXIF: where and when it was taken) */
export const keepLocationConsent: ConsentSetting = {
  id: 'keep-location',
  uses: (input) => input.keepMetadata === true,
  beforePublish: true,
  withheld: (input) => ({ ...input, keepMetadata: false }),
  values: (input) => input.keepMetadata,
  messages: {
    label:
      'Keep the location and details of photos and videos (EXIF). Anyone who sees them can read where they were taken.',
    withheld: 'The location and details of photos and videos are removed before upload.',
  },
};

export const mediaConsent: readonly ConsentSetting[] = [uploadServersConsent, keepLocationConsent];
