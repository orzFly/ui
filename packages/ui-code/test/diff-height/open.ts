// Builds page.tsx on the packages' source and opens it in a real Chromium, which happy-dom is no
// stand-in for: it lays nothing out.
import { randomUUID } from "node:crypto";
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { build, defaultClientConditions } from "vite";
import { launchChromium } from "../../../../scripts/chromium.ts";
import { CONTRACTS } from "../../../../scripts/contracts.ts";
import { optimizedTailwind } from "../../../../scripts/optimized-tailwind.ts";
import { serve } from "../../../../scripts/static-server.ts";
import { delay, openTab } from "../../../../scripts/story-tab.ts";
import { orz } from "../../../ui/src/vite/index.ts";
import type { Case, Seen } from "./page.tsx";

const ROOT = fileURLToPath(new URL("../../../..", import.meta.url));

export interface Opened {
  /** What a reader saw of each case, `width` px wide, until pierre had drawn them in their colours. */
  see: (width: number, dark?: boolean) => Promise<Record<Case, Seen>>;
  close: () => Promise<void>;
}

export async function openPage(chromium: string): Promise<Opened> {
  const dir = join(ROOT, ".tmp", `diff-height-${randomUUID()}`);
  mkdirSync(dir, { recursive: true });
  const dist = join(dir, "dist");
  await build({
    configFile: false,
    logLevel: "error",
    root: import.meta.dirname,
    // The packages' source, one copy of what each brings.
    resolve: {
      conditions: ["@orz/source", ...defaultClientConditions],
      dedupe: ["react", "react-dom", "@pierre/diffs"],
    },
    plugins: [
      optimizedTailwind(tailwindcss),
      // The page finds the parts by their names.
      orz({ contracts: CONTRACTS, hash: false }),
    ],
    build: { outDir: dist, minify: false, chunkSizeWarningLimit: 20_000 },
  });
  const { url, server } = await serve(dist, { port: 0 });
  // Where a session bus is named and does not answer, Chromium waits 25 seconds for it.
  process.env.DBUS_SESSION_BUS_ADDRESS = "disabled:";
  const { cdp, close } = await launchChromium({
    path: chromium,
    pointer: "fine",
    profileDir: join(dir, "profile"),
  });
  return {
    async see(width, dark = false) {
      const tab = await openTab(cdp, { width: width + 40, height: 900 });
      await tab.send("Page.navigate", {
        url: `${url}/?width=${width}${dark ? "&dark" : ""}`,
      });
      // As long as the test has: a busy machine takes its time, and one DevTools call gives up at 30 s.
      let seen: Record<Case, Seen> | null = null;
      while (seen === null) {
        await delay(200);
        seen = await tab.evaluate("window.diffsSeen ?? null");
      }
      await tab.close();
      return seen;
    },
    async close() {
      await close();
      await new Promise((done) => server.close(done));
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
