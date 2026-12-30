/**
 * `StrAppNav`, registered as a stub. Apart from `manifest.ts`, which the element uses too: a
 * bundle would run the registration with the element, after what builds on it
 */

import type { StoreData } from '@stufftr/core/helpers/stores';
import { registerComponent, strictInput } from '@stufftr/plugins/components';
import { flag, schemaObject as object, text, texts } from '@stufftr/plugins/contractSchemas';
import { menuProperties } from './manifest';

const shown = (what: string, stores: string) => ({
  ...text,
  stores,
  description: `${what}; \`""\`: none`,
});
/** What the reader sees and arranged here: theirs, for the component that shows it */
const own = (label: string, max: 'device' | 'private', readers: string[] = []): StoreData => ({
  label,
  default: max,
  max,
  merge: 'newest',
  readers,
});

registerComponent({
  id: 'str-app-nav',
  tagName: 'str-app-nav',
  // Its "New" finds manifests too
  load: async () => {
    const [
      { manifestMenuSearch },
      { listMenuSearches, MANIFEST_SEARCH, registerMenuSearch },
      { followManifestDrafts, manifestDrafts },
    ] = await Promise.all([
      import('@stufftr/render/manifestSearch'),
      import('@stufftr/plugins/menu'),
      import('@stufftr/posts/browser'),
    ]);
    if (!listMenuSearches().some(({ id }) => id === MANIFEST_SEARCH))
      registerMenuSearch(
        manifestMenuSearch({
          drafts: {
            note: 'Draft',
            read: async () => {
              await followManifestDrafts();
              return manifestDrafts();
            },
          },
        })
      );
    return import('./appNav');
  },
  input: strictInput(
    {
      chats: { ...flag, description: "false: without the reader's chats" },
      create: {
        type: 'array',
        items: { enum: ['dm', 'group', 'channel', 'community'] },
        description:
          'What "New" can start, as in `StrChatPanel`; `[]`: no chats. Default: all but `channel`',
      },
      manifests: {
        type: 'array',
        items: object(
          {
            src: { ...text, description: "A manifest's address (30078:…, naddr1…)" },
            label: { ...text, description: "Its name here; default the manifest's own" },
            icon: { ...text, description: "An icon's name or an emoji" },
          },
          ['src']
        ),
        description: 'The manifests in the menu, each with its sections',
      },
      chat: shown("The open chat: a `StrChat`'s `conversation`", 'chat'),
      manifest: shown("The open manifest: a `StrDashboard`'s `src`", 'manifest'),
      section: shown("The open manifest's section: its `section`", 'manifest'),
      space: shown("The space a group's page runs in: its `space`", 'manifest'),
      post: shown(
        'The open post, a pinned one: the `address` of a `StrPost`; bind it, and posts\' "⋯" menus offer "Pin to the menu"',
        'post'
      ),
      added: {
        ...texts,
        stores: 'arranged',
        description:
          'Addresses of the manifests the reader added; a list of their own to bind, and to keep with `persist`',
      },
      pinned: {
        type: 'array',
        items: {
          anyOf: [
            text,
            object({ post: text, label: text, until: { type: 'number' } }, ['post', 'label']),
          ],
        },
        stores: 'arranged',
        description: 'What the reader pinned; a post until a time (Unix seconds) with `until`',
      },
      folded: {
        type: 'object',
        stores: 'arranged',
        description: 'What the reader folded or opened',
      },
    },
    {
      description:
        "An app's menu with its search: the reader's chats and manifests with their sections; pressing one opens it",
    }
  ),
  stores: {
    path: 'nav',
    data: {
      chat: own('The open chat', 'device', ['StrChat']),
      manifest: own('The open page', 'device', ['StrDashboard']),
      post: own('The open post', 'device', ['StrPost']),
      arranged: own('What you added, pinned and folded', 'private'),
    },
  },
  output: object({
    chat: text,
    manifest: text,
    section: text,
    space: text,
    added: texts,
    pinned: { type: 'array' },
    post: text,
    folded: { type: 'object' },
  }),
  events: {
    chat: 'str-menu-select',
    manifest: 'str-menu-select',
    section: 'str-menu-select',
    space: 'str-menu-select',
    post: 'str-menu-select',
    added: 'str-menu-added',
    pinned: 'str-menu-pin',
    folded: 'str-menu-fold',
  },
  viewOnly: true,
  properties: menuProperties,
});
