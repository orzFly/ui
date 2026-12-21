// The class names the components carry, as this build spells them: readable in development and
// tests, short in a production build. Selectors an app writes in JS go through here; one that
// spells `"orz-button"` itself matches nothing once the build hashes the names.
export { cls, partClass, readPart, sel } from "#names";
export type {
  OrzClass,
  PartInput,
  PartName,
  PartState,
} from "../contract.ts";
