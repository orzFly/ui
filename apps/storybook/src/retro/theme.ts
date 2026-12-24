import { type Palette, solarized, type Theme } from "@orz/themes";
import href from "./skin.css?url";

const skin = { name: "retro", href };

/** A theme with a skin of its own, on both sides. */
export const retro: Theme = {
  id: "retro",
  label: "Retro",
  light: { ...(solarized.light as Palette), skin },
  dark: { ...(solarized.dark as Palette), skin },
};
