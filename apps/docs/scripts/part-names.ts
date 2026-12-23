// A part's class as a page's HTML may spell it. The scripts that read a page read it from the dev
// server, where names are readable, and from a build, where they are short. The two never meet:
// the build fails where an app's own class is spelled as a short name (@orz/ui/vite).
import { shortName } from "../../../packages/ui/src/names/hash.ts";

/** `name` (`orz-fence-tools`) as each build spells it. */
export const partSpellings = (name: string): string[] => [
  name,
  shortName(name),
];
