/**
 * @stufftr/core/helpers - JSON Schema, the language of contracts (ADR-0008)
 *
 * Fields, actions and components declare what they take (`input`) and give (`output`) as JSON
 * Schema (draft 2020-12), so manifests, other apps and other languages can read the contracts.
 */

/** A JSON Schema (draft 2020-12): `true`/`false` or an object of keywords */
export type JsonSchema = boolean | { readonly [keyword: string]: unknown };
