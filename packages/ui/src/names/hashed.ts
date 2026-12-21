// The short names, `XXfZR`: what `#names` resolves to under the `orz-hashed` condition, which
// the Vite plugin sets in a production build. The plugin gives the CSS the same names, from the
// same function.
import { NAMES, type OrzClass } from "../contract.ts";
import { shortName } from "./hash.ts";
import { namesOf } from "./parts.ts";

const SHORT = new Map<string, string>(
  NAMES.map((name) => [name, shortName(name)]),
);

const names = namesOf((name: OrzClass) => {
  const short = SHORT.get(name);
  if (short === undefined)
    throw new Error(`${name} is not in the @orz/ui contract`);
  return short;
});

export const cls = names.cls;
export const sel = names.sel;
export const partClass = names.partClass;
export const readPart = names.readPart;
