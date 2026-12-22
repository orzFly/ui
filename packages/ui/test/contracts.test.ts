// @vitest-environment node
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CONTRACTS } from "../../../scripts/contracts.ts";
import { collisions } from "../src/names/hash.ts";
import { lookIn, namesIn, partsIn } from "../src/names/shape.ts";

const ROOT = join(import.meta.dirname, "../../..");

/** Each value that more than one package's list holds, with the packages. */
function shared(of: (contract: (typeof CONTRACTS)[number]) => string[]) {
  const packages = new Map<string, string[]>();
  for (const contract of CONTRACTS)
    for (const name of of(contract))
      packages.set(name, [...(packages.get(name) ?? []), contract.package]);
  return [...packages].filter(([, owners]) => owners.length > 1);
}

describe("the workspace's contracts", () => {
  it("are every package's that has one", () => {
    const written = readdirSync(join(ROOT, "packages"))
      .map((name) => `packages/${name}`)
      .filter((dir) => existsSync(join(ROOT, dir, "src/contract.ts")));
    expect(CONTRACTS.map((contract) => contract.dir).sort()).toEqual(written);
  });

  it.each(CONTRACTS.map((contract) => [contract.package, contract] as const))(
    "%s's is under its own name",
    (name, { dir }) => {
      const manifest = readFileSync(join(ROOT, dir, "package.json"), "utf8");
      expect(JSON.parse(manifest).name).toBe(name);
    },
  );

  // An app's `unstyled` and its stylesheets name looks and parts without the package they are of.
  it("name no look and no part twice", () => {
    expect(shared(({ LOOKS }) => [...LOOKS])).toEqual([]);
    expect(shared(({ CONTRACT }) => Object.keys(CONTRACT))).toEqual([]);
  });

  it("give no two names one short name", () => {
    expect(
      collisions(CONTRACTS.flatMap(({ CONTRACT }) => namesIn(CONTRACT))),
    ).toEqual([]);
  });
});

describe.each(
  CONTRACTS.map((contract) => [contract.package, contract] as const),
)("%s's looks", (_, contract) => {
  it.each([...contract.LOOKS])("%s has its look and its base file", (look) => {
    const css = join(ROOT, contract.dir, "src/css");
    expect(existsSync(join(css, `${look}.css`))).toBe(true);
    expect(existsSync(join(css, `${look}.base.css`))).toBe(true);
  });

  it.each([...contract.LOOKS])("%s draws a part", (look) => {
    expect(partsIn(contract, look)).not.toEqual([]);
  });

  it.each(Object.keys(contract.CONTRACT))("%s is drawn by a look", (part) => {
    expect(contract.LOOKS).toContain(lookIn(contract, part));
  });
});
