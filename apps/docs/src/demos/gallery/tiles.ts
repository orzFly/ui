import { PACKAGE_TILES } from "./packages.tsx";
import { PATTERNS } from "./patterns.tsx";
import { PRIMITIVES } from "./primitives.tsx";
import { dirOf, type Tile } from "./tile.tsx";

/** Every tile, in the order the sheet shows them: `@orz/ui`'s primitives, then its patterns. */
export const TILES: Tile[] = [...PRIMITIVES, ...PATTERNS, ...PACKAGE_TILES];

export interface Group {
  /** The package's directory, `ui-code`. */
  dir: string;
  tiles: Tile[];
}

/** A section a package, ordered by directory as Storybook orders them, so `@orz/ui` comes first. */
export const GROUPS: Group[] = [
  ...new Set(TILES.map((tile) => dirOf(tile.title))),
]
  .sort()
  .map((dir) => ({
    dir,
    tiles: TILES.filter((tile) => dirOf(tile.title) === dir),
  }));
