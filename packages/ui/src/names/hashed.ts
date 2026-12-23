// The short names, `XXfZR`: what `#names` resolves to under the `orz-hashed` condition, which
// the Vite plugin sets in a production build. The plugin gives the CSS the same names, from the
// same function.
import { CONTRACT } from "../contract.ts";
import { shortName } from "./hash.ts";
import { namesSpelt } from "./parts.ts";
import { type ContractParts, type NamesOf, namesIn } from "./shape.ts";

/** The names of another contract's parts, readable or short as `@orz/ui`'s own are in this build. */
export function namesOf<const C extends ContractParts>(parts: C): NamesOf<C> {
  const shorts = new Map(
    namesIn(parts).map((name) => [name, shortName(name)] as const),
  );
  return namesSpelt(parts, (name) => {
    const short = shorts.get(name);
    if (short === undefined) throw new Error(`${name} is not in this contract`);
    return short;
  });
}

/** What an element's `data-slot` says in this build: `name`, or nothing where `orz-hashed` resolved. */
export function slotOf(_name: string): string | undefined {
  return undefined;
}

/** Writes `data-slot` on an element made by hand, where `slotOf` gives a name. */
export function setSlot(_el: Element, _name: string): void {}

// Annotated by name: destructured, each of the four would spell the whole contract out in the
// declarations.
const names: NamesOf<typeof CONTRACT> = namesOf(CONTRACT);

export const cls: typeof names.cls = names.cls;
export const sel: typeof names.sel = names.sel;
export const partClass: typeof names.partClass = names.partClass;
export const readPart: typeof names.readPart = names.readPart;
