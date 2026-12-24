import postcss from "postcss";
import selectorParser from "postcss-selector-parser";
import type { Manifest } from "vite";

/** What the server entry hands back for one URL. */
export interface RenderedPage {
  status: 200 | 404;
  head: string;
  html: string;
}

/**
 * Loads fonts.css's stand-in faces, which are on the reader's machine, before any text is laid
 * out. Firefox starts on no later face of a stack, a local one included, while an earlier one is
 * still coming, and would draw the page in the system's own face until then; one already loaded it
 * uses. A face the machine lacks rejects.
 */
const STAND_INS = `document.fonts.forEach((face) => / Fallback"?$/.test(face.family) && face.load().catch(() => {}))`;

/**
 * Puts a rendered page into index.html's `<!--head-->` and `<!--app-->` slots, and the stand-ins'
 * script first in its body: after every stylesheet, whose rules it reads.
 */
export function fillTemplate(template: string, page: RenderedPage): string {
  for (const slot of ["<!--head-->", "<body>", "<!--app-->"]) {
    if (!template.includes(slot)) throw new Error(`index.html lacks ${slot}`);
  }
  // A function replacer, so a `$&` in the page is not read as a pattern.
  return template
    .replace("<!--head-->", () => page.head)
    .replace("<body>", () => `<body>\n    <script>${STAND_INS}</script>`)
    .replace("<!--app-->", () => page.html);
}

/**
 * The chunk `key` and the chunks it imports, by their keys in the manifest: those a page needs
 * before it can hydrate. `without` are left out, and what they import with them.
 */
export function chunksOf(
  manifest: Manifest,
  key: string,
  without: ReadonlySet<string> = new Set(),
  into = new Set<string>(),
): Set<string> {
  const chunk = manifest[key];
  if (!chunk || into.has(key) || without.has(key)) return into;
  into.add(key);
  for (const imported of chunk.imports ?? [])
    chunksOf(manifest, imported, without, into);
  return into;
}

/**
 * What a stylesheet can draw on a page, read once: each of its selectors that names a class. A
 * look names its containers and hosts too (`.orz-masthead .orz-avatar`), so one class of a sheet
 * on a page says nothing: a whole selector has to find its classes there.
 */
export function selectorsIn(css: string): selectorParser.Selector[] {
  const found: selectorParser.Selector[] = [];
  postcss.parse(css).walkRules((rule) => {
    for (const each of selectorParser().astSync(rule.selector).nodes) {
      let named = false;
      each.walkClasses(() => {
        named = true;
      });
      if (named) found.push(each);
    }
  });
  return found;
}

/**
 * Whether every class `selector` asks for is among `drawn`: of an `:is()` list one entry is enough,
 * and a `:not()` asks for none. A skin's rules ask for a `data-skin`, which no page is served with.
 */
function canMatch(
  selector: selectorParser.Selector,
  drawn: ReadonlySet<string>,
): boolean {
  return selector.nodes.every((node) =>
    node.type === "class"
      ? drawn.has(node.value)
      : node.type === "attribute" && node.attribute === "data-skin"
        ? false
        : node.type === "pseudo" && /^:(is|where|has)$/.test(node.value)
          ? node.nodes.some((each) => canMatch(each, drawn))
          : true,
  );
}

/** Whether a stylesheet draws something on a page that carries the classes `drawn`. */
export const draws = (
  selectors: readonly selectorParser.Selector[],
  drawn: ReadonlySet<string>,
) => selectors.some((each) => canMatch(each, drawn));

/** Every class a page's elements carry. */
export const classesIn = (html: string) =>
  new Set(
    [...html.matchAll(/\sclass="([^"]*)"/g)].flatMap(([, list = ""]) =>
      list.split(/\s+/),
    ),
  );

/**
 * The stylesheets of a page's own chunks that index.html does not link, for the page to: a part's
 * look comes with the module that draws the part, so until the page's scripts had run, its HTML
 * would stand without it. A chunk the page only loads later (a renderer) counts when the server
 * drew something of its into the page.
 */
export function stylesOf(
  manifest: Manifest,
  page: { file: string; html: string },
  shared: ReadonlySet<string>,
  read: (file: string) => readonly selectorParser.Selector[],
): string[] {
  const own = chunksOf(manifest, page.file, shared);
  const linked = new Set(
    [...shared].flatMap((key) => manifest[key]?.css ?? []),
  );
  const styles = new Set<string>();
  for (const key of own)
    for (const file of manifest[key]?.css ?? []) styles.add(file);
  const drawn = classesIn(page.html);
  const later = [...own];
  for (const key of later)
    for (const lazy of manifest[key]?.dynamicImports ?? [])
      for (const each of chunksOf(manifest, lazy, shared)) {
        if (own.has(each)) continue;
        own.add(each);
        later.push(each);
        for (const file of manifest[each]?.css ?? [])
          if (draws(read(file), drawn)) styles.add(file);
      }
  return [...styles].filter((file) => !linked.has(file));
}

/** The files every page draws its first screen with: running text, and the code in it. */
const FIRST_FONTS = [
  "atkinson-hyperlegible-next-ui/latin-normal.woff2",
  "openmono/OpenMono-Regular-latin.woff2",
];

/**
 * The links that fetch a page's fonts beside its stylesheets. A browser asks for a font only once
 * it has laid out text in it, so without these a page is drawn twice, and what the second drawing
 * moves, it moves under the reader.
 */
export function fontPreloads(manifest: Manifest, base: string): string[] {
  return FIRST_FONTS.map((font) => {
    const key = Object.keys(manifest).find((each) =>
      each.endsWith(`/ui/fonts/${font}`),
    );
    if (key === undefined) throw new Error(`the build has no ${font}`);
    return `<link rel="preload" as="font" type="font/woff2" crossorigin href="${base}${manifest[key]?.file}">`;
  });
}
