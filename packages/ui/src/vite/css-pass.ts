// The CSS half of a hashed build: each contract name a selector writes as a class becomes the
// short name `#names` gives the components under `orz-hashed`, worked out by the same function,
// so the two agree without sharing a table. JavaScript is left alone: a renamed string there
// would as likely be a user's text or a URL as a class.
import postcss from "postcss";
import { type NameContract, orzSelectors, selectorProblems } from "./check.ts";

export interface CssPass {
  /** The stylesheet with its names renamed, or null when it is unchanged. */
  code: string | null;
  /** What the checks found, each message once. */
  problems: string[];
}

/** Checks one stylesheet's selectors and, when `hashed`, gives contract names their short names. */
export function cssPass(
  code: string,
  contract: NameContract,
  hashed: boolean,
): CssPass {
  if (!contract.mentions(code, hashed)) return { code: null, problems: [] };
  const root = postcss.parse(code);
  const problems = new Set<string>();
  let renamed = false;
  for (const { ast, write } of orzSelectors(root, contract, hashed)) {
    // Checked before renaming, so a short name the app wrote stands out from those this pass gives.
    for (const { message } of selectorProblems(ast, contract, hashed))
      problems.add(message);
    if (!hashed) continue;
    let changed = false;
    ast.walkClasses((node) => {
      const short = contract.names.get(node.value);
      if (short === undefined) return;
      node.value = short;
      changed = true;
    });
    if (changed) {
      write(ast.toString());
      renamed = true;
    }
  }
  return { code: renamed ? root.toString() : null, problems: [...problems] };
}
