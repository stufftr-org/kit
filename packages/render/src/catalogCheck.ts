/**
 * @stufftr/render - json-render's catalog of the built entries (#693), compiled with Zod's
 * `z.fromJSONSchema` from the contracts: what checking a spec reads (`specIssues`), and the
 * catalog's prompt for an AI. Only checking imports this module (Q24 on #698): drawing reads the
 * entries (`buildCatalog`) and loads no Zod of ours. A contract is compiled once per built catalog.
 */

import { type Catalog, defineCatalog } from '@json-render/core';
import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';
import { z } from 'zod';
import { type BuiltCatalog, PUBLISH_ACTION } from './catalog';
import { renderSchema } from './schema';

// No `new Function`: the catalog is built under a strict CSP (no `unsafe-eval`) too
z.config({ jitless: true });

/** A contract as Zod */
export const zodOf = (schema: JsonSchema): z.ZodType =>
  z.fromJSONSchema(schema as never) as z.ZodType;

const compiled = new WeakMap<BuiltCatalog, Catalog>();

/** json-render's catalog of `built`: its components' props and actions' params as Zod */
export function jsonRenderCatalog(built: BuiltCatalog): Catalog {
  const known = compiled.get(built);
  if (known) return known;
  const definition = {
    components: Object.fromEntries(
      [...built.entries.values()].map((entry) => [
        entry.type,
        {
          props: zodOf(entry.props),
          slots: [...entry.slots],
          events: [...entry.events],
          description: entry.description,
        },
      ])
    ),
    actions: Object.fromEntries(
      [...built.actions].map(([name, params]) => [
        name,
        {
          params: zodOf(params),
          description: name === PUBLISH_ACTION ? 'Publishes the post' : name,
        },
      ])
    ),
  };
  const catalog = defineCatalog(renderSchema, definition) as unknown as Catalog;
  compiled.set(built, catalog);
  return catalog;
}
