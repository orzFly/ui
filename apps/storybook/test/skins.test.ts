// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import {
  shippedDrawn,
  shippedPseudos,
} from "../../../packages/ui/scripts/build-css.ts";
import { contractData } from "../../../packages/ui/scripts/contract-data.ts";
import { handedDown } from "../../../packages/ui/scripts/handed-down.ts";
import { skinLint } from "../../../packages/ui/src/cli/skin-lint.ts";
import { CONTRACTS } from "../../../scripts/contracts.ts";
import { SKINS } from "../.storybook/skins.ts";

const APP = join(import.meta.dirname, "..");

// As its author runs `orzui skin lint`, over the contracts of this source. The lint asks which parts
// are undrawn of the looks the skin turns off alone, so only their files are compiled for it: the
// whole package took five seconds, and past the limit on a busy machine (UI-701).
it.each(Object.entries(SKINS))(
  "the %s skin draws every part of the looks it turns off, and passes orzui skin lint",
  async (_, { unstyled, css }) => {
    const dir = mkdtempSync(join(APP, "../../node_modules/.cache-skins-"));
    try {
      const [ui] = CONTRACTS;
      const [pseudos, drawn] = await Promise.all([
        shippedPseudos(ui.dir),
        shippedDrawn(ui.dir, unstyled),
      ]);
      const contract = join(dir, "contract.json");
      writeFileSync(
        contract,
        JSON.stringify(
          contractData(ui, {
            pseudos,
            drawn,
            handedDown: handedDown(),
          }),
        ),
      );
      let said = "";
      const say = (text: string) => {
        said += text;
      };
      const code = await skinLint(
        [
          "--contract",
          contract,
          "--unstyled",
          unstyled.join(","),
          join(APP, css),
        ],
        { out: say, err: say },
      );
      expect({ code, said }).toEqual({ code: 0, said: "" });
    } finally {
      rmSync(dir, { recursive: true });
    }
  },
);
