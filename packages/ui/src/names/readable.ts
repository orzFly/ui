// The names as they read, `orz-button`: what `#names` resolves to everywhere but a hashed build.
import { CONTRACT } from "../contract.ts";
import { namesSpelt } from "./parts.ts";
import type { ContractParts, NamesOf } from "./shape.ts";

/** The names of another contract's parts, readable or short as `@orz/ui`'s own are in this build. */
export function namesOf<const C extends ContractParts>(parts: C): NamesOf<C> {
  return namesSpelt(parts, (name) => name);
}

// Annotated by name: destructured, each of the four would spell the whole contract out in the
// declarations.
const names: NamesOf<typeof CONTRACT> = namesOf(CONTRACT);

export const cls: typeof names.cls = names.cls;
export const sel: typeof names.sel = names.sel;
export const partClass: typeof names.partClass = names.partClass;
export const readPart: typeof names.readPart = names.readPart;
