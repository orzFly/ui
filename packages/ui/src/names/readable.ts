// The names as they read, `orz-button`: what `#names` resolves to everywhere but a hashed build.
import { namesOf } from "./parts.ts";

const names = namesOf((name) => name);

export const cls = names.cls;
export const sel = names.sel;
export const partClass = names.partClass;
export const readPart = names.readPart;
