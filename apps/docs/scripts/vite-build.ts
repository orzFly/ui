// node vite-build.ts <name> <config>: one of the site's Vite builds, from the inline config
// buildSite passes as JSON, in a process of its own (`viteBuild` in build.ts says why).
import { build, type InlineConfig } from "vite";
import { guardMemory } from "../../../scripts/memory-guard.ts";

const [name = "", config = ""] = process.argv.slice(2);
guardMemory(`the docs site's ${name} build`);
await build(JSON.parse(config) as InlineConfig);
