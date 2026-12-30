/**
 * @stufftr/plugin-profile/components - A person on a page (`StrPerson`), the button that follows
 * them (`StrFollow`) and scanning a person's QR code (`StrPersonScan`), registered as stubs: their elements load when one is placed.
 */

import { registerComponent, strictInput } from '@stufftr/plugins/components';
import { text } from '@stufftr/plugins/contractSchemas';

const PERSON = 'an `npub1…`, `nprofile1…` or hex key';
const chatLink = {
  ...text,
  description:
    'Shows "Start chat": the address of a page with `StrChatPanel`, `{npub}` for the person, e.g. `#chat={npub}`',
};

registerComponent({
  id: 'str-person',
  tagName: 'str-person',
  load: () => import('./web/person'),
  input: strictInput(
    {
      person: { ...text, description: `Who: ${PERSON}. Default: the reader, once signed in` },
      chatLink,
    },
    {
      description:
        "A person's card: picture, name, address, website and what they say of themselves, a Follow button and their QR code",
    }
  ),
  viewOnly: true,
});

registerComponent({
  id: 'str-follow',
  tagName: 'str-follow',
  load: () => import('./web/follow'),
  input: strictInput(
    { person: { ...text, description: `Whom to follow: ${PERSON}` } },
    {
      required: ['person'],
      description:
        'Follow, or Following: a click adds the person to the follow list of the reader, or takes them off it',
    }
  ),
  viewOnly: true,
});

registerComponent({
  id: 'str-person-scan',
  tagName: 'str-person-scan',
  load: () => import('./web/personScan'),
  input: strictInput(
    { chatLink },
    {
      description:
        '"Scan a QR code" of a person, with the camera, from an image or pasted: then their card, with Follow',
    }
  ),
  viewOnly: true,
});
