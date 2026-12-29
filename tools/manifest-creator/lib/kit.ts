/**
 * What the creator's editor, preview and lists draw with, loaded together by `loadKit`: the
 * elements, and the components and fields a manifest may place
 */

// "Fill with AI" in the forms' menus: the AIs to choose from, and the dialog
import '@stufftr/ai/claude';
import '@stufftr/ai/gemini';
import '@stufftr/ai/components';
import '@stufftr/article/web';
import '@stufftr/calendar/components';
import '@stufftr/calendar/web';
// Adds "Embed / Share" to posts' menus
import '@stufftr/embed/web';
// The built-in fields as stubs: they load when a previewed manifest uses them
import '@stufftr/list/stub';
// The theme kept in this browser (the theme editor's `keep`)
import '@stufftr/local/web/keep';
import '@stufftr/map/components';
import '@stufftr/place-review/components';
import '@stufftr/plugin-date/stub';
import '@stufftr/plugin-geo/web';
import '@stufftr/plugin-group/web';
import '@stufftr/plugin-hashtag/web';
import '@stufftr/plugin-identifier/web';
import '@stufftr/plugin-links/stub';
import '@stufftr/plugin-markdown/web';
import '@stufftr/plugin-media/web';
import '@stufftr/plugin-payment/stub';
import '@stufftr/plugin-profile/stub';
import '@stufftr/plugin-qr/stub';
import '@stufftr/plugin-reference/web';
import '@stufftr/plugin-spec/web';
import '@stufftr/plugin-stars/web';
import '@stufftr/plugin-venue/web';
import '@stufftr/plugin-wiki-entity/web';
import '@stufftr/ui/web/segmented';
import '@stufftr/ui/web/tabs';
import '@stufftr/ui/web/theme-editor';
import { setComposerDefaults } from '@stufftr/web';
import '@stufftr/web/built-in-fields';
import '@stufftr/web/components';
import '@stufftr/web/render';
import '@stufftr/web/standard-fields';
import '@stufftr/wiki/components';

// Every composer, also the "Add" dialogs of page sections, offers the outbox
setComposerDefaults({ drafts: true, schedule: true, uploadLater: true });
