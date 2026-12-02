// The pictures of each demo that /demos/ shows: which files, what they wear, how large. Read by the
// wall (demo-wall.tsx) and by the script that takes them (scripts/wall.ts), so the two cannot
// part; it imports nothing that Node cannot run.
import type { DemoLook } from "../page.ts";

/** The theme the site wears until its visitor picks one, which the lead demo's pictures wear. */
export const SITE_THEME = "default";

/** A demo's picture as a phone shows it, and as a desktop shows the lead and the rest. */
export const PICTURE_SIZE = {
  desktop: [1440, 900],
  // As tall as the right column beside it at every width from lg up, rounded up: what it has
  // over falls between that column's two pictures.
  lead: [1440, 1040],
  phone: [390, 844],
} as const satisfies Record<string, readonly [number, number]>;

export interface DemoPicture {
  /** The file under public/demos/, which the site serves at `demos/<file>`. */
  file: string;
  look: { theme: string; mode: "light" | "dark"; style?: string };
  /** Its size in CSS pixels: the demo's preview as it was drawn. */
  size: readonly [width: number, height: number];
  /** Drawn for a phone, under a coarse pointer; else for a desktop's fine one. */
  phone: boolean;
}

/**
 * The pictures of the demo at `/demos/<dir>/`: one for a desktop and one for a phone, and for the
 * demo in the site's own look ("site") each of those light and dark.
 */
export function picturesOf(dir: string, look: DemoLook): DemoPicture[] {
  const looks =
    look === "site"
      ? (["light", "dark"] as const).map((mode) => ({
          look: { theme: SITE_THEME, mode },
          suffix: mode === "dark" ? "-dark" : "",
        }))
      : [{ look, suffix: "" }];
  return [false, true].flatMap((phone) =>
    looks.map(({ look: worn, suffix }) => ({
      file: `${dir}${phone ? "-phone" : ""}${suffix}.svg`,
      look: worn,
      size: phone
        ? PICTURE_SIZE.phone
        : look === "site"
          ? PICTURE_SIZE.lead
          : PICTURE_SIZE.desktop,
      phone,
    })),
  );
}
