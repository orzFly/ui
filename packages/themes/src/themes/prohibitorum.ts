import { citrus } from "../prohibitorum/citrus.ts";
import { graphite } from "../prohibitorum/graphite.ts";
import { lagoon } from "../prohibitorum/lagoon.ts";
import { lavender } from "../prohibitorum/lavender.ts";
import { matcha } from "../prohibitorum/matcha.ts";
import { nord } from "../prohibitorum/nord.ts";
import { sakura } from "../prohibitorum/sakura.ts";
import { sand } from "../prohibitorum/sand.ts";
import { prohibitorumTheme } from "../prohibitorum.ts";
import type { Theme } from "../types.ts";

// Prohibitorum's colour schemes in its own order; see src/prohibitorum.ts.
export const prohibitorum: Theme = prohibitorumTheme([
  graphite,
  nord,
  sand,
  matcha,
  sakura,
  lavender,
  lagoon,
  citrus,
]);
