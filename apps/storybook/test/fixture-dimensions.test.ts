import { readFileSync } from "node:fs";
import { FILES } from "@orz/fixtures/files.ts";
import { isImageFile } from "@orz/ui-content";
import { describe, expect, it } from "vitest";

const DIR = new URL("../../fixtures/src/attachment/", import.meta.url);

/** The size the file itself says: a PNG's header, an SVG's root element. */
function naturalSize(name: string) {
  const bytes = readFileSync(new URL(name, DIR));
  if (name.endsWith(".png"))
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  const [root = ""] = /<svg[^>]*>/.exec(bytes.toString()) ?? [];
  const of = (side: string) =>
    Number(new RegExp(`\\s${side}="(\\d+)"`).exec(root)?.[1]);
  return { width: of("width"), height: of("height") };
}

// A place held at a wrong size moves the page when the picture arrives, which the stories and
// the demos are there to show does not happen.
describe("the sample pictures' dimensions", () => {
  const pictures = Object.values(FILES).filter(isImageFile);

  it.each(pictures.map((picture) => [picture.name, picture] as const))(
    "%s has the size its file says",
    (name, picture) => {
      expect(picture.dimensions).toEqual(naturalSize(name));
    },
  );
});
