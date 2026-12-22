// The classes this package's parts carry, as the build spells them: readable in development and
// tests, short in a production build, as @orz/ui's own are.
import { type NamesOf, namesOf } from "@orz/ui/names";
import { CONTRACT } from "./contract.ts";

const names: NamesOf<typeof CONTRACT> = namesOf(CONTRACT);

export const cls: typeof names.cls = names.cls;
export const sel: typeof names.sel = names.sel;
export const partClass: typeof names.partClass = names.partClass;
export const readPart: typeof names.readPart = names.readPart;
