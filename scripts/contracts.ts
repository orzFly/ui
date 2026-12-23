// Every package's contract, read from its source, so what runs on the workspace (the CSS build,
// the look imports, the apps' Vite plugin, the inventories, the tests) needs no build first. A
// package that writes a `src/contract.ts` takes its line here; packages/ui/test/contracts.test.ts
// fails on one that is missing.
import * as ui from "../packages/ui/src/contract.ts";
import type { ContractInput } from "../packages/ui/src/vite/contracts.ts";
import * as uiAnsi from "../packages/ui-ansi/src/contract.ts";
import * as uiAsciinema from "../packages/ui-asciinema/src/contract.ts";
import * as uiChart from "../packages/ui-chart/src/contract.ts";
import * as uiCode from "../packages/ui-code/src/contract.ts";
import * as uiCodemirror from "../packages/ui-codemirror/src/contract.ts";
import * as uiContent from "../packages/ui-content/src/contract.ts";
import * as uiHex from "../packages/ui-hex/src/contract.ts";
import * as uiJson from "../packages/ui-json/src/contract.ts";
import * as uiMail from "../packages/ui-mail/src/contract.ts";
import * as uiMarkdown from "../packages/ui-markdown/src/contract.ts";
import * as uiMermaid from "../packages/ui-mermaid/src/contract.ts";

/** A package's contract and its directory, from the repository's root. */
export interface WorkspaceContract extends ContractInput {
  dir: string;
}

const contract = (
  name: string,
  dir: string,
  { CONTRACT, LOOKS, LOOK_OF }: Omit<ContractInput, "package">,
): WorkspaceContract => ({ package: name, dir, CONTRACT, LOOKS, LOOK_OF });

/** Every package with a contract, `@orz/ui` first. */
export const CONTRACTS: readonly WorkspaceContract[] = [
  contract("@orz/ui", "packages/ui", ui),
  contract("@orz/ui-ansi", "packages/ui-ansi", uiAnsi),
  contract("@orz/ui-asciinema", "packages/ui-asciinema", uiAsciinema),
  contract("@orz/ui-chart", "packages/ui-chart", uiChart),
  contract("@orz/ui-code", "packages/ui-code", uiCode),
  contract("@orz/ui-codemirror", "packages/ui-codemirror", uiCodemirror),
  contract("@orz/ui-content", "packages/ui-content", uiContent),
  contract("@orz/ui-hex", "packages/ui-hex", uiHex),
  contract("@orz/ui-json", "packages/ui-json", uiJson),
  contract("@orz/ui-mail", "packages/ui-mail", uiMail),
  contract("@orz/ui-markdown", "packages/ui-markdown", uiMarkdown),
  contract("@orz/ui-mermaid", "packages/ui-mermaid", uiMermaid),
];
