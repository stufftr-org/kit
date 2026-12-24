/**
 * @stufftr/web/render - Setting a drawn element's properties in <str-render>: its resolved props
 * as the component maps them, the field's checks and errors, written only when they changed
 */

import { sameValue } from '@stufftr/core/helpers/json';
import type { NostrPostManifest, PostField } from '@stufftr/manifest/types';
import {
  elementProperties,
  type ManifestRelaysContext,
  type RenderMode,
} from '@stufftr/render/components';
import type { ResolvedElement } from '@stufftr/render/resolve';
import { setGivenProperties } from '../elementProps';
import { setAttribute } from './renderDom';
import { fieldChecks, fieldErrors } from './renderPost';
import type { Drawn } from './renderTypes';

export interface PropertiesContext {
  mode: RenderMode;
  /** The loader's post, whose rules a field's `rule` checks name */
  post?: NostrPostManifest;
  /** What publishing refused, by element id */
  refused?: Readonly<Record<string, string>>;
  /** The field's entry in the loader's field list */
  field?: PostField;
  /** Whether the spec's relays are used, and where unanswered ones go (#705) */
  manifestRelays?: ManifestRelaysContext;
  /** The state pointers the page keeps (`persist`): the reader's own, like `/post` */
  kept?: readonly string[];
}

/** Sets the element's properties and attributes that changed; registers a field's checks */
export function setElementProperties(
  element: Element,
  drawn: Drawn,
  resolved: ResolvedElement,
  context: PropertiesContext
): void {
  const { runtime, component } = drawn;
  const valuePath = resolved.bindings.value;
  const checks = fieldChecks(valuePath, resolved.element.props, context.post);
  if (valuePath !== undefined && checks) runtime.registerField(valuePath, { checks });
  const errors = fieldErrors(runtime, valuePath, context.refused?.[resolved.id]);
  const properties = elementProperties(component, resolved.props, {
    id: resolved.id,
    mode: context.mode,
    state: runtime.state(),
    ...(errors.length > 0 ? { errors } : {}),
    ...(context.field ? { field: context.field } : {}),
    ...(context.manifestRelays ? { manifestRelays: context.manifestRelays } : {}),
    written: (resolved.element.props ?? {}) as Record<string, unknown>,
    ...(resolved.scope ? { scope: resolved.scope } : {}),
    ...(context.kept ? { kept: context.kept } : {}),
  });
  const attributes = new Set(component.attributes ?? []);
  // A property given before and not now (a field's error once fixed) gets the element's own (#705)
  setGivenProperties(
    element,
    properties,
    drawn.given,
    (name, value) =>
      attributes.has(name) ? setAttribute(element, name, value) : Reflect.set(element, name, value),
    sameValue
  );
}
