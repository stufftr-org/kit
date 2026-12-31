# @stufftr/json-render-lit

Draws [json-render](https://github.com/vercel-labs/json-render) specs with custom elements: state, two-way bindings, `visible`, `repeat`, named slots, actions and checks.
It works with any custom elements, Lit's or others, and with plain ones like `button`; it knows nothing of Nostr.
stufftr's own `<str-render>` is built on it ([`@stufftr/web`](../web/README.md)).

```bash
npm install @stufftr/json-render-lit
```

It depends on `lit` and `@json-render/core` (pinned to 0.24.0, since json-render changes things in minor versions).

## Example

```ts
import '@stufftr/json-render-lit/web';

const view = document.createElement('json-render');
view.components = {
  Card: { tagName: 'section', props: [], events: {} },
  Text: { tagName: 'p', props: ['textContent'], events: {} },
  Input: {
    tagName: 'input',
    props: ['value', 'placeholder'],
    events: { value: 'input' },
    outputValue: (_, event) => (event.target as HTMLInputElement).value,
  },
  Button: { tagName: 'button', props: ['textContent'], events: { press: 'click' } },
};
view.handlers = { greet: (params) => alert(`Hello ${params.name}`) };
view.spec = {
  root: 'card',
  state: { name: 'Ada' },
  elements: {
    card: { type: 'Card', props: {}, children: ['name', 'hello', 'greet'] },
    name: { type: 'Input', props: { value: { $bindState: '/name' } }, children: [] },
    hello: { type: 'Text', props: { textContent: { $template: 'Hello ${/name}' } }, children: [] },
    greet: {
      type: 'Button',
      props: { textContent: 'Greet' },
      on: { press: { action: 'greet', params: { name: { $state: '/name' } } } },
      children: [],
    },
  },
};
document.body.append(view);
```

## Main entry: `@stufftr/json-render-lit`

No UI framework and no DOM; another renderer could be built on it.

- `createRuntime(spec, options)`: a spec's state and actions: `{ store, state(), set(path, value), isReadOnly(path), setHost(host), context(scope?), execute(binding, scope?, trigger?, own?), registerField(path, config), validate(path), validateAll(), results(), subscribe(listener) }`.
  - `state` is merged over the spec's own; `handlers` are the app's actions, `functions` those of `$computed`, `checks` check functions beside json-render's.
  - `hostPath` (`/host`) and `host`: a part of the state only the app writes (`setHost`).
  - `gestures` (`['press', 'submit']`): the events that may run the app's actions; without it, every event may.
  - `confirm` asks the user before an action with `confirm`; without it, such an action runs.
    `guard(action, own)` is asked before every action of the app's.
  - `prepareChecks(config)` changes a field's checks before they are registered, e.g. to refuse a regular expression.
  - `now` is the clock of the loop guard.
- Private values: a component's `private` names the props that take a value the rest of the spec may not read. Drawing it calls `runtime.keepPrivate(path)` for the path each is bound to; from then on `state()` and every expression give `true` there (or the empty value), and only those props get the value. `isPrivate(path)`, `privatePaths()`, `onPrivate(listener)`.
- `isShown(visible, context)`: whether a `visible` condition is met; none: shown.
- `resolveElement(spec, id, context, scope?, bind?)`: one element now: its resolved `props`, its `bindings` (prop → state path), and the elements in its `children` and `slots`; `undefined` when it is hidden.
  `bind` binds props to a state path without the spec saying so.
- `startState`, `isAtHost`, `resolvePushed`, `MAX_PROPAGATION`, `ACTION_REFUSED`: parts of the above.

## Lit: `@stufftr/json-render-lit/web`

### `<json-render>`

| Property | |
| --- | --- |
| `spec` | The spec. Check one you didn't write first (`validateSpec` of `@json-render/core`) |
| `components` | The component of each element type: an object by type, or a function |
| `state` | Merged over the spec's own state |
| `host` | What the app tells the spec, read-only at `/host` |
| `handlers`, `functions`, `checks` | As for `createRuntime` |
| `gestures` | Default `['press', 'submit']` |
| `confirmAction` | Asks before an action with `confirm`; default the browser's own question |
| `messages` | What is said about a page that can't be drawn in full (`DrawingMessages`) |

`runtime` is the page's `createRuntime` result.
`json-render-state-change` comes with `{ changes, state }`.
Parts: `body`, and `issue` for each message.

A **component** (`JsonRenderComponent`):

- `tagName`, and `load` when its code should load the first time it is drawn;
- `props`: the props its element takes. **Others never reach the element**, so a spec can't set `innerHTML` unless you list it;
- `attributes`: those of them set as attributes, not as properties;
- `events`: the DOM event of each event and bound prop (`{ press: 'click', value: 'input' }`);
- `outputValue(prop, event)`: a bound prop's new value; default `event.detail[prop]`;
- `properties(props, { id, state, errors })`: the element's properties, when they aren't the props as they are.

An element with a bound `value` and `checks` in its props is checked at each change of its value, and gets the messages as `errors`, if it takes that prop.

### An element of your own: `/web/drawing`

`createDrawing(options)` is what `<json-render>` is built on, for an element with rules of its own; importing it registers no element.
`draw(parent, spec, runtime)` draws or updates and returns what is wrong with the page; everything that changes ends in the one option `redraw`.
`elements` are the elements drawn, by their place in the tree, and `idOf(element)` says which element of the spec one is (several, when it is repeated).
The options (`DrawingOptions`) say, among others: an element's tag and properties, props it binds itself (`bind`), elements that open a state of their own (`scope`) or draw what is inside them themselves (`drawsOwnChildren(component, at)`), and the actions of an event (`actions`).
[`renderDrawing.ts`](../web/src/render/renderDrawing.ts) is a full example.

`/web/element-props` has `setGivenProperties` and `elementDefault`: a property given before and left out now gets its element's own default back.

## Differences from json-render's own renderers

Compared with the source of `@json-render/react` 0.24.0.

| | `@json-render/react` | Here | Why |
| --- | --- | --- | --- |
| Components | Functions getting `props`, `emit`, `bindings` | Custom elements getting properties, answering with DOM events | An element doesn't know its renderer |
| Props | All reach the component | Only those the component lists | Elements have properties like `innerHTML` |
| Who runs an action | Any event | `press` and `submit` (`gestures`) | A spec from someone else can't act without the user |
| `/host` | – | Read-only for the spec | It can rely on what the app says |
| Actions of one event | One after another | Started in order, not waited for | As `<str-render>` had it |
| `confirm` declined | The action fails | It ends quietly | Saying no isn't an error |
| Unknown type or action | A warning in the console; `fallback` | A message on the page | The page's author sees it |
| `checks` | Each component asks for them | The renderer registers and runs them | Elements don't know about checks |
| Changes answering each other | – | Stopped after 100 without a pause | They would freeze the page |
| Drawing after a change | Only what changed | The whole spec is walked, only changed properties are set | Simpler; may change later |
| `visible` over `$item` on a `repeat` inside a `repeat` | Decides over the inner list as a whole | Filters its items, as on an outer one | The same words mean the same |

Not here: `watch`, custom directives, `push` and `pop`, `navigate`, streaming, devtools.
