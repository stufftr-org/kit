/**
 * Plugins' buttons on a person's card (actions at `person:card`, `@stufftr/plugins/actions`), e.g.
 * Zap of `@stufftr/plugin-payment`: each opens its element in a dialog, loaded then, with the
 * person's npub as `to`.
 */

import { type Action, actionsAt, loadAction } from '@stufftr/plugins/actions';
import { nothing } from 'lit';
import { html as staticHtml, unsafeStatic } from 'lit/static-html.js';

/** The buttons for a person, whose name heads the dialogs; `opened`: the actions whose element is loaded, `open` loads one */
export const personActions = (
  { npub, name }: { npub: string; name: string },
  opened: ReadonlySet<string>,
  open: (action: Action) => void
) =>
  actionsAt('person:card').map((action) => {
    const { id, label = id, tagName, attributes = {} } = action;
    if (!tagName) return nothing;
    const tag = unsafeStatic(tagName);
    const given = unsafeStatic(
      Object.entries(attributes)
        .map(([name, value]) => `${name}="${value}"`)
        .join(' ')
    );
    return staticHtml`<str-dialog-button
      label=${label}
      heading=${name}
      exportparts="button"
      @str-open=${() => open(action)}
    >
      ${opened.has(id) ? staticHtml`<${tag} ${given} .to=${npub}></${tag}>` : nothing}
    </str-dialog-button>`;
  });

/** Loads an action's element; undefined when it couldn't be loaded */
export const loadPersonAction = (action: Action): Promise<Action | undefined> =>
  loadAction(action.id).catch(() => undefined);
