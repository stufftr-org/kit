import { ENVELOPE_SCHEMA_ID, type Envelope } from '@stufftr/manifest/envelope';

/**
 * Photos and videos of a gig: the photos and videos post type of `@stufftr/plugin-media`
 * (`media-post-v1`, which it `extends`) linking the gig (`a` tag), shown in its "Photos and
 * videos", whose "Add" fills `event` with the gig's address
 */
export const EVENT_MEDIA_ENVELOPE: Envelope = {
  $schema: ENVELOPE_SCHEMA_ID,
  id: 'event-media-v1',
  version: '1.0.0',
  metadata: {
    name: 'Event photos and videos',
    description:
      "Photos (NIP-68, kind 20) or a video (NIP-71, kind 21 or 22) of a calendar event, shown in the event page's gallery",
    tags: ['event', 'photo', 'video', 'nip68', 'nip71'],
  },
  extends: 'media-post-v1',
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'post',
        elements: {
          post: {
            type: 'StrPost',
            props: {
              // The alt as before #698: without the link it fills
              alt: {
                // biome-ignore lint/suspicious/noTemplateCurlyInString: the manifest's template syntax, as data
                pattern: 'Event photos and videos: ${title}; Caption: ${caption}; Tags: ${tags}',
                mode: 'text',
              },
            },
            children: ['media', 'title', 'caption', 'event', 'tags'],
          },
          media: {
            type: 'StrMedia',
            props: {
              description: 'Photos of the event (the stage, the crowd, the place), or a video',
            },
            children: [],
          },
          event: {
            type: 'StrText',
            props: {
              label: 'Event',
              description: 'The gig (or the artist page) the photos or video are of',
              type: 'string',
              required: true,
              mapTo: [
                {
                  kind: 20,
                  target: 'tag',
                  tagName: 'a',
                },
                {
                  kind: 21,
                  target: 'tag',
                  tagName: 'a',
                },
                {
                  kind: 22,
                  target: 'tag',
                  tagName: 'a',
                },
              ],
            },
            children: [],
            visible: false,
          },
        },
      },
    },
  ],
};
