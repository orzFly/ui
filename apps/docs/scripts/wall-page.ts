// What runs inside a demo's page to draw its picture for /demos/: the page as one SVG that needs
// nothing from outside, a <foreignObject> holding the DOM, the CSS rules it uses and the fonts it
// loaded. wall.ts evaluates `pageScript(…)` in the page over the DevTools protocol.
//
// Each function here is self-contained: no imports, no names from this module's scope but the
// other functions' own, which `pageScript` declares beside them. That is what lets the page run
// their source, and what lets a test run each one in Node.

/** A selector list split at its top-level commas; an escaped comma (`\,` in a Tailwind class) and
 * one inside parentheses or brackets stays. */
export function splitSelectors(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let current = "";
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "\\") {
      current += c + (text[i + 1] ?? "");
      i++;
      continue;
    }
    if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    if (c === "," && depth === 0) {
      out.push(current);
      current = "";
    } else current += c;
  }
  out.push(current);
  return out;
}

/**
 * A selector without its pseudo-elements, which no element matches, so asking the document
 * whether it matches anything asks about the element they belong to: `.a:hover::before` is
 * `.a:hover`. Pseudo-classes stay: the document answers them as they hold now, which is what
 * the picture shows, and taking one out of `:where(… :not(:last-child))` would leave a list the
 * browser forgives into matching nothing.
 */
export function stripPseudo(selector: string): string {
  return selector.replace(
    /(?<!\\)(?:::[\w-]+(?:\([^)]*\))?|:(?:before|after|first-line|first-letter)(?![\w-]))/g,
    "",
  );
}

/** Viewport lengths (`vh`, `dvh`, `svw`, `vmin`…) in declarations, as pixels of the page drawn. */
export function viewportUnits(
  declarations: string,
  width: number,
  height: number,
): string {
  return declarations.replace(
    /(-?\d*\.?\d+)(?:d|s|l)?v(h|w|min|max)\b/g,
    (_, n: string, unit: string) => {
      const size =
        unit === "h"
          ? height
          : unit === "w"
            ? width
            : unit === "min"
              ? Math.min(width, height)
              : Math.max(width, height);
      return `${(Number(n) * size) / 100}px`;
    },
  );
}

/**
 * `:root` as the page's `<html>` too. In the picture the root is `<svg>`, and a theme's rule on
 * `:root` has to land on the `<html>` inside it, beside the stylesheet's own `.dark`, to outrank
 * it as it does on the page.
 */
export function rootSelector(selector: string): string {
  return selector.replace(/(?<!\\):root(?![\w-])/g, ":is(html,:root)");
}

/** The text inside the parentheses that open at `at`, and where they close. */
function balanced(text: string, at: number): [inner: string, end: number] {
  let depth = 0;
  for (let i = at; i < text.length; i++) {
    const c = text[i];
    if (c === "\\") {
      i++;
      continue;
    }
    if (c === "(") depth++;
    else if (c === ")" && --depth === 0) return [text.slice(at + 1, i), i + 1];
  }
  return [text.slice(at + 1), text.length];
}

/**
 * A shadow tree's selector list, for its rules once the tree is drawn as ordinary children of
 * its host, which `scope` selects: `:host` is the host, `:host(x)` the host when it is `x`,
 * `::slotted(x)` an `x` among them, and anything else a descendant of the host.
 */
export function scopeShadowSelector(
  selectorText: string,
  scope: string,
): string {
  return splitSelectors(selectorText)
    .map((part) => {
      let s = part.trim();
      let slotted = s.indexOf("::slotted(");
      while (slotted >= 0) {
        const [inner, end] = balanced(s, slotted + "::slotted".length);
        s = `${s.slice(0, slotted)} ${inner}${s.slice(end)}`;
        slotted = s.indexOf("::slotted(");
      }
      if (s.startsWith(":host(")) {
        const [inner, end] = balanced(s, ":host".length);
        return `${scope}${inner}${s.slice(end)}`;
      }
      if (/^:host(?![\w-])/.test(s))
        return `${scope}${s.slice(":host".length)}`;
      return `${scope} ${s}`;
    })
    .join(",");
}

/** The addresses `url(…)` names in CSS text that the picture would have to fetch. */
export function cssUrls(text: string): string[] {
  const found: string[] = [];
  for (const match of text.matchAll(
    /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]*))\s*\)/g,
  )) {
    const url = match[1] ?? match[2] ?? match[3] ?? "";
    if (url === "" || /^(?:data:|#|about:)/.test(url)) continue;
    found.push(url);
  }
  return found;
}

/**
 * A computed `filter` made of drop shadows only, each as SVG's `feDropShadow` takes it; null for
 * any other filter. The blur length is the standard deviation, as the Filter Effects spec writes
 * the function out in SVG (unlike box-shadow's blur, which is twice it).
 */
export function dropShadows(
  filter: string,
): { color: string; dx: number; dy: number; deviation: number }[] | null {
  const one =
    /drop-shadow\(\s*((?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([^)]*\)|#[\da-f]+|[a-z]+)\s+(-?[\d.]+)px\s+(-?[\d.]+)px(?:\s+([\d.]+)px)?\s*\)/gi;
  const found = [...filter.matchAll(one)];
  if (found.length === 0 || filter.replace(one, "").trim() !== "") return null;
  return found.map(([, color = "", dx = "0", dy = "0", blur = "0"]) => ({
    color,
    dx: Number(dx),
    dy: Number(dy),
    deviation: Number(blur),
  }));
}

/**
 * Where a box's one background picture is drawn, from its computed `background-position` and
 * `background-size` and the picture's own size, in the box the background is placed in; null
 * for a placement this does not read (`calc()`, keywords, more than one layer).
 */
export function backgroundPlacement(
  box: { width: number; height: number },
  picture: { width: number; height: number },
  position: string,
  size: string,
): { x: number; y: number; width: number; height: number } | null {
  let width = picture.width;
  let height = picture.height;
  const sized = /^(-?[\d.]+)px (-?[\d.]+)px$/.exec(size.trim());
  if (sized) {
    width = Number(sized[1]);
    height = Number(sized[2]);
  } else if (!/^auto(?: auto)?$/.test(size.trim())) return null;
  const at = position.trim().split(/\s+/);
  if (at.length !== 2) return null;
  const place = (value: string, room: number) => {
    const percent = /^(-?[\d.]+)%$/.exec(value);
    if (percent) return (Number(percent[1]) / 100) * room;
    const px = /^(-?[\d.]+)px$/.exec(value);
    return px ? Number(px[1]) : null;
  };
  const x = place(at[0] ?? "", box.width - width);
  const y = place(at[1] ?? "", box.height - height);
  return x === null || y === null ? null : { x, y, width, height };
}

/** Text for an XML element's content or an attribute's value. */
/** An `@font-face` rule's or a `FontFace`'s weight as the range it covers: `400` is 400 to 400,
 * `200 800` a variable face's span, and no weight at all any. */
export function fontWeights(text: string): [number, number] {
  const keyword: Record<string, number> = { normal: 400, bold: 700 };
  const values = text
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((value) => keyword[value] ?? Number(value));
  if (values.length === 0 || values.some(Number.isNaN)) return [1, 1000];
  return [values[0], values.at(-1) ?? values[0]];
}

export function escapeXml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export interface SnapshotOptions {
  /** The element the picture shows, alone: a selector for it. */
  part: string;
  /** Where that element is drawn, in CSS pixels from the viewport's corner. */
  box: { x: number; y: number; width: number; height: number };
  /** The picture's `<desc>`, written as it is. */
  desc: string;
}

export interface Snapshot {
  svg: string;
  /** What the picture holds, in characters: the DOM, the CSS rules, the inlined fonts. */
  bytes: { dom: number; css: number; fonts: number };
}

/** The page as one SVG; runs in the page, through `pageScript`. */
async function snapshot({
  part,
  box,
  desc,
}: SnapshotOptions): Promise<Snapshot> {
  const width = innerWidth;
  const height = innerHeight;
  const root = document.documentElement;
  // Every element and its copy, in one order, taken before either is changed.
  const live = [...root.querySelectorAll("*")];
  const copy = root.cloneNode(true) as HTMLElement;
  const twins = [...copy.querySelectorAll("*")];
  const twinOf = new Map(live.map((el, i) => [el, twins[i] as Element]));
  const liveOf = new Map(twins.map((twin, i) => [twin, live[i] as Element]));

  const dataUrl = async (href: string) => {
    const blob = await (await fetch(new URL(href, location.href))).blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  };

  // What a form shows lives in properties the markup does not carry.
  for (const el of live) {
    const twin = twinOf.get(el);
    if (!twin) continue;
    if (el instanceof HTMLInputElement) {
      if (el.type === "checkbox" || el.type === "radio")
        twin.toggleAttribute("checked", el.checked);
      else if (el.type !== "file") twin.setAttribute("value", el.value);
    } else if (el instanceof HTMLTextAreaElement) {
      twin.textContent = el.value;
    } else if (el instanceof HTMLOptionElement) {
      twin.toggleAttribute("selected", el.selected);
    }
  }
  // A canvas becomes the picture it holds.
  for (const el of live) {
    if (!(el instanceof HTMLCanvasElement)) continue;
    const twin = twinOf.get(el);
    let src: string;
    try {
      src = el.toDataURL();
    } catch {
      continue;
    }
    if (!twin) continue;
    const img = document.createElement("img");
    for (const { name, value } of [...twin.attributes])
      img.setAttribute(name, value);
    img.setAttribute("src", src);
    img.setAttribute("width", String(el.clientWidth));
    img.setAttribute("height", String(el.clientHeight));
    twin.replaceWith(img);
  }
  // A block wholly outside the picture keeps its box and draws nothing: a gallery's hundred
  // tiles under the fold would otherwise make most of the picture, and the site's header and the
  // demo's bar above it are drawn by WebKit over the picture, as it draws any sticky or
  // positioned part inside a <foreignObject> where the page would have it, not where the picture
  // shows the page. Its size is pinned, and flex leaves it be, so nothing in the picture moves; a
  // table's parts share their columns with the rows in it, and stay whole.
  // Where each element and all it holds are drawn, an overlay that spills out of its parent
  // included; an empty box draws nowhere.
  type Extent = { top: number; left: number; bottom: number; right: number };
  const extents = new Map<Element, Extent | null>();
  for (const el of live.toReversed()) {
    const r = el.getBoundingClientRect();
    let extent: Extent | null =
      r.width > 0 || r.height > 0
        ? { top: r.top, left: r.left, bottom: r.bottom, right: r.right }
        : null;
    for (const child of el.children) {
      const inner = extents.get(child);
      if (!inner) continue;
      extent = extent
        ? {
            top: Math.min(extent.top, inner.top),
            left: Math.min(extent.left, inner.left),
            bottom: Math.max(extent.bottom, inner.bottom),
            right: Math.max(extent.right, inner.right),
          }
        : inner;
    }
    extents.set(el, extent);
  }
  const pruned = new Set<Element>();
  // The part is the picture's whole page: what stands beside it and every box it sits in (the
  // site's header, the demo's bar) is gone, so the part starts at the page's corner and its own
  // size is pinned. WebKit draws a positioned part of a <foreignObject> where the page inside
  // has it, not moved with the rest of the picture, so the page must begin where the picture
  // does.
  const shown = document.querySelector(part);
  if (!shown) throw new Error(`no ${part} on the page`);
  for (
    let at: Element | null = shown;
    at && at !== root;
    at = at.parentElement
  ) {
    for (const beside of at.parentElement?.children ?? []) {
      const twin = twinOf.get(beside);
      if (beside === at || beside.localName === "head" || !twin) continue;
      const extent = extents.get(beside);
      if (
        extent &&
        extent.bottom > box.y &&
        extent.top < box.y + box.height &&
        extent.right > box.x &&
        extent.left < box.x + box.width
      )
        continue;
      twin.replaceChildren();
      (twin as HTMLElement).style.display = "none";
      pruned.add(twin);
    }
  }
  const shownTwin = twinOf.get(shown) as HTMLElement;
  shownTwin.style.width = `${box.width}px`;
  shownTwin.style.height = `${box.height}px`;
  for (const el of live) {
    const twin = twinOf.get(el);
    if (
      !(el instanceof HTMLElement) ||
      !twin ||
      pruned.has(twin) ||
      !copy.contains(twin)
    )
      continue;
    const at = extents.get(el);
    if (
      !at ||
      (at.bottom > box.y &&
        at.top < box.y + box.height &&
        at.right > box.x &&
        at.left < box.x + box.width)
    )
      continue;
    const style = getComputedStyle(el);
    if (
      !/^(?:block|flow-root|flex|grid|list-item)$/.test(style.display) ||
      style.position === "fixed" ||
      el.closest("table")
    )
      continue;
    twin.replaceChildren();
    pruned.add(twin);
    const pin = (twin as HTMLElement).style;
    pin.width = style.width;
    pin.height = style.height;
    pin.flex = "none";
    pin.visibility = "hidden";
  }
  // WebKit fetches a picture's CSS backgrounds only once it first draws the picture, and often
  // never draws them after (raymond's ticks); a background that is one SVG, drawn once, goes in
  // as that SVG, under what the box holds.
  for (const el of live) {
    const twin = twinOf.get(el);
    if (
      !(el instanceof HTMLElement) ||
      !(twin instanceof HTMLElement) ||
      pruned.has(twin) ||
      !copy.contains(twin)
    )
      continue;
    const style = getComputedStyle(el);
    const url = /^url\("(data:image\/svg\+xml[^"]*)"\)$/.exec(
      style.backgroundImage,
    )?.[1];
    if (!url || style.backgroundRepeat !== "no-repeat") continue;
    const comma = url.indexOf(",");
    const text = url.slice(0, comma).endsWith(";base64")
      ? atob(url.slice(comma + 1))
      : decodeURIComponent(url.slice(comma + 1));
    const drawn = new DOMParser().parseFromString(
      text,
      "image/svg+xml",
    ).documentElement;
    const own = {
      width: Number.parseFloat(drawn.getAttribute("width") ?? ""),
      height: Number.parseFloat(drawn.getAttribute("height") ?? ""),
    };
    if (drawn.localName !== "svg" || !(own.width > 0 && own.height > 0))
      continue;
    // Placed in the padding box, as an absolute child is; another origin moves it by the edge.
    const rect = el.getBoundingClientRect();
    const edge = (side: string) =>
      Number.parseFloat(style.getPropertyValue(side)) || 0;
    const padding = {
      width:
        rect.width - edge("border-left-width") - edge("border-right-width"),
      height:
        rect.height - edge("border-top-width") - edge("border-bottom-width"),
    };
    const shift = { x: 0, y: 0, width: 0, height: 0 };
    if (style.backgroundOrigin === "content-box") {
      shift.x = edge("padding-left");
      shift.y = edge("padding-top");
      shift.width = -shift.x - edge("padding-right");
      shift.height = -shift.y - edge("padding-bottom");
    } else if (style.backgroundOrigin === "border-box") {
      shift.x = -edge("border-left-width");
      shift.y = -edge("border-top-width");
      shift.width = -shift.x + edge("border-right-width");
      shift.height = -shift.y + edge("border-bottom-width");
    }
    const at = backgroundPlacement(
      {
        width: padding.width + shift.width,
        height: padding.height + shift.height,
      },
      own,
      style.backgroundPosition,
      style.backgroundSize,
    );
    if (!at) continue;
    const svg = document.importNode(drawn, true) as unknown as SVGSVGElement;
    svg.setAttribute("width", String(at.width));
    svg.setAttribute("height", String(at.height));
    svg.setAttribute("aria-hidden", "true");
    svg.style.cssText = `position:absolute;left:${at.x + shift.x}px;top:${at.y + shift.y}px;z-index:-1;pointer-events:none`;
    twin.style.backgroundImage = "none";
    twin.style.isolation = "isolate";
    if (style.position === "static") twin.style.position = "relative";
    twin.append(svg);
  }
  // WebKit draws no CSS filter function on a part of an SVG (mermaid's shadowed nodes), only an
  // SVG filter: a drop shadow there goes in as one, in sRGB as CSS's is.
  let shadowed = 0;
  for (const el of live) {
    if (!(el instanceof SVGGraphicsElement) || el instanceof SVGSVGElement)
      continue;
    const twin = twinOf.get(el);
    const host = twin?.parentElement?.closest("svg");
    if (!(twin instanceof SVGElement) || !host || !copy.contains(twin))
      continue;
    const shadows = dropShadows(getComputedStyle(el).filter);
    if (!shadows) continue;
    // The region as a share of the part's own box: Chrome reads a region in user space against
    // the parent's, before the part's own transform. A part with no area draws nothing to shade.
    const bbox = el.getBBox();
    if (bbox.width === 0 || bbox.height === 0) continue;
    const pad =
      Math.max(
        ...shadows.map(
          ({ dx, dy, deviation }) =>
            Math.abs(dx) + Math.abs(dy) + 3 * deviation,
        ),
      ) + 1;
    const ns = "http://www.w3.org/2000/svg";
    const filter = document.createElementNS(ns, "filter");
    const id = `wall-shadow-${++shadowed}`;
    for (const [name, value] of [
      ["id", id],
      ["x", -pad / bbox.width],
      ["y", -pad / bbox.height],
      ["width", 1 + (2 * pad) / bbox.width],
      ["height", 1 + (2 * pad) / bbox.height],
      ["color-interpolation-filters", "sRGB"],
    ] as const)
      filter.setAttribute(name, String(value));
    for (const { color, dx, dy, deviation } of shadows) {
      const shadow = document.createElementNS(ns, "feDropShadow");
      shadow.setAttribute("dx", String(dx));
      shadow.setAttribute("dy", String(dy));
      shadow.setAttribute("stdDeviation", String(deviation));
      shadow.setAttribute("flood-color", color);
      filter.append(shadow);
    }
    let defs = [...host.children].find((child) => child.localName === "defs");
    if (!defs) {
      defs = document.createElementNS(ns, "defs");
      host.prepend(defs);
    }
    defs.append(filter);
    twin.style.filter = `url(#${id})`;
  }
  // A box scrolled along shows its content moved by as much.
  for (const el of live) {
    if (el.scrollTop === 0 && el.scrollLeft === 0) continue;
    for (const child of twinOf.get(el)?.children ?? []) {
      if (child instanceof HTMLElement || child instanceof SVGElement)
        child.style.translate = `${-el.scrollLeft}px ${-el.scrollTop}px`;
    }
  }

  const rules: string[] = [];
  const emit = (
    list: CSSRuleList,
    into: string[],
    top: boolean,
    scope: string | null,
  ) => {
    for (const rule of list) {
      if (rule instanceof CSSStyleRule) {
        let selector = rule.selectorText;
        if (top && scope !== null)
          selector = scopeShadowSelector(selector, scope);
        else if (top) {
          const meets = splitSelectors(selector).some((part) => {
            const s = stripPseudo(part).trim();
            if (s === "" || /^[>+~&]/.test(s)) return true;
            try {
              return document.querySelector(s) !== null;
            } catch {
              return true;
            }
          });
          if (!meets) continue;
        }
        const inner: string[] = [];
        emit(rule.cssRules, inner, false, scope);
        into.push(
          `${rootSelector(selector)}{${viewportUnits(rule.style.cssText, width, height)}${inner.join("")}}`,
        );
      } else if (rule instanceof CSSMediaRule) {
        // Decided here, at the page's size: inside an <img> it would be the image's.
        if (matchMedia(rule.conditionText).matches)
          emit(rule.cssRules, into, top, scope);
      } else if (rule instanceof CSSImportRule) {
        if (
          rule.styleSheet &&
          matchMedia(rule.media.mediaText || "all").matches
        )
          emit(rule.styleSheet.cssRules, into, top, scope);
      } else if (
        rule instanceof CSSFontFaceRule ||
        rule instanceof CSSKeyframesRule ||
        rule instanceof CSSPageRule ||
        rule.constructor.name === "CSSStartingStyleRule"
      ) {
        // Fonts come in below, inlined; nothing in a picture moves or prints.
      } else if ("cssRules" in rule && rule.cssRules instanceof CSSRuleList) {
        const inner: string[] = [];
        emit(rule.cssRules, inner, top, scope);
        if (inner.length > 0) {
          const head = rule.cssText.slice(0, rule.cssText.indexOf("{")).trim();
          into.push(`${head}{${inner.join("")}}`);
        }
      } else if ("style" in rule && rule.style instanceof CSSStyleDeclaration) {
        // Declarations nested after a nested rule.
        into.push(viewportUnits(rule.style.cssText, width, height));
      } else {
        into.push(rule.cssText);
      }
    }
  };
  for (const sheet of document.styleSheets) {
    if (sheet.disabled) continue;
    if (sheet.media.mediaText && !matchMedia(sheet.media.mediaText).matches)
      continue;
    try {
      emit(sheet.cssRules, rules, true, null);
    } catch {}
  }

  // A shadow tree (pierre's diffs-container) is drawn as the host's own children, its rules
  // scoped to the host. Out of its shadow the page's own base rules reach it too (preflight's
  // `pre` and `code`), so each of its elements also carries, inline, what those rules set as the
  // tree had it.
  const KEPT = [
    "font-family",
    "font-size",
    "font-weight",
    "font-style",
    "font-feature-settings",
    "font-variation-settings",
    "line-height",
    "letter-spacing",
    "color",
    "background-color",
    "white-space",
    "tab-size",
    "text-decoration-line",
    "text-align",
    "vertical-align",
    "display",
    "box-sizing",
    "margin",
    "padding",
    "border-width",
    "border-style",
    "list-style-type",
  ];
  let flat = 0;
  const unshadow = (node: Node): Node[] => {
    if (node instanceof HTMLSlotElement)
      return node
        .assignedNodes({ flatten: true })
        .map((n) => n.cloneNode(true));
    if (node instanceof HTMLStyleElement || node instanceof HTMLLinkElement)
      return [];
    const c = node.cloneNode(false);
    if (node instanceof Element && c instanceof Element) {
      const computed = getComputedStyle(node);
      const kept = KEPT.map(
        (name) => `${name}:${computed.getPropertyValue(name)}`,
      ).join(";");
      c.setAttribute("style", `${c.getAttribute("style") ?? ""};${kept}`);
    }
    for (const child of node.childNodes)
      for (const x of unshadow(child)) c.appendChild(x);
    return [c];
  };
  for (const el of live) {
    const shadow = el.shadowRoot;
    const twin = twinOf.get(el);
    if (!shadow || !twin || pruned.has(twin) || !copy.contains(twin)) continue;
    const scope = `[data-flat="${++flat}"]`;
    twin.setAttribute("data-flat", String(flat));
    for (const sheet of [
      ...shadow.adoptedStyleSheets,
      ...[...shadow.querySelectorAll("style")].flatMap((s) => s.sheet ?? []),
    ])
      emit(sheet.cssRules, rules, true, scope);
    twin.replaceChildren(...[...shadow.childNodes].flatMap(unshadow));
  }

  // Pictures from blob: or another address become data: URLs: an image loads nothing.
  for (const img of copy.querySelectorAll("img")) {
    const original = liveOf.get(img);
    const src =
      (original instanceof HTMLImageElement && original.currentSrc) ||
      img.getAttribute("src");
    img.removeAttribute("srcset");
    img.removeAttribute("sizes");
    img.removeAttribute("loading");
    if (!src || src.startsWith("data:")) continue;
    try {
      img.setAttribute("src", await dataUrl(src));
    } catch {
      img.removeAttribute("src");
    }
  }
  for (const el of copy.querySelectorAll("image, use")) {
    for (const name of ["href", "xlink:href"]) {
      const href = el.getAttribute(name);
      if (!href || /^(?:data:|#)/.test(href)) continue;
      try {
        el.setAttribute(name, await dataUrl(href));
      } catch {
        el.removeAttribute(name);
      }
    }
  }
  for (const el of copy.querySelectorAll(
    "script, link, style, meta, title, noscript, template, base, source",
  ))
    el.remove();
  for (const el of copy.querySelectorAll(
    "iframe, video, audio, embed, object",
  )) {
    for (const name of ["src", "srcdoc", "data", "poster"])
      el.removeAttribute(name);
  }
  // A picture's links go nowhere, and where they went can be the server's own (a dev server's
  // `/@fs/<a path on the machine>` for a fixture): each keeps an href, which rules may ask for.
  for (const el of copy.querySelectorAll("a[href], area[href], form[action]")) {
    el.setAttribute(el.localName === "form" ? "action" : "href", "#");
  }

  // The fonts the page loaded, inlined: an <img> fetches none.
  const loaded = [...document.fonts].filter((f) => f.status === "loaded");
  const faces: string[] = [];
  let fontBytes = 0;
  const collectFaces = async (list: CSSRuleList) => {
    for (const rule of list) {
      if (rule instanceof CSSFontFaceRule) {
        const family = rule.style
          .getPropertyValue("font-family")
          .replace(/["']/g, "")
          .trim();
        const range = rule.style
          .getPropertyValue("unicode-range")
          .replace(/\s/g, "");
        // A face is one file per weight and style as well as per range
        // (OpenMono's), and a variable one spans its weights ("200 800").
        const weight = fontWeights(rule.style.getPropertyValue("font-weight"));
        const style = rule.style.getPropertyValue("font-style") || "normal";
        const used = loaded.some((f) => {
          const loadedWeight = fontWeights(f.weight);
          return (
            f.family.replace(/["']/g, "") === family &&
            f.unicodeRange.replace(/\s/g, "").toLowerCase() ===
              (range || "u+0-10ffff").toLowerCase() &&
            f.style === style &&
            loadedWeight[0] <= weight[1] &&
            weight[0] <= loadedWeight[1]
          );
        });
        const url = /url\(["']?([^"')]+\.woff2)["']?\)/.exec(
          rule.style.getPropertyValue("src"),
        )?.[1];
        if (!used || !url) continue;
        const data = await dataUrl(
          new URL(url, rule.parentStyleSheet?.href ?? location.href).href,
        );
        fontBytes += data.length;
        faces.push(
          rule.cssText.replace(
            /src:[^;]+;/,
            `src: url("${data}") format("woff2");`,
          ),
        );
      } else if ("cssRules" in rule && rule.cssRules instanceof CSSRuleList) {
        await collectFaces(rule.cssRules);
      }
    }
  };
  for (const sheet of document.styleSheets) {
    try {
      await collectFaces(sheet.cssRules);
    } catch {}
  }

  // Whatever else the rules and the inline styles point at, inlined too.
  let css = rules.join("\n");
  const inlineStyled = [...copy.querySelectorAll<HTMLElement>("[style]")];
  const wanted = new Set([
    ...cssUrls(css),
    ...inlineStyled.flatMap((el) => cssUrls(el.getAttribute("style") ?? "")),
  ]);
  for (const url of wanted) {
    let data = "";
    try {
      data = await dataUrl(url);
    } catch {}
    const swap = (text: string) =>
      text
        .replaceAll(`url("${url}")`, `url("${data}")`)
        .replaceAll(`url('${url}')`, `url("${data}")`)
        .replaceAll(`url(${url})`, `url("${data}")`);
    css = swap(css);
    for (const el of inlineStyled)
      el.setAttribute("style", swap(el.getAttribute("style") ?? ""));
  }
  for (const el of inlineStyled)
    el.setAttribute(
      "style",
      viewportUnits(el.getAttribute("style") ?? "", width, height),
    );

  const head =
    copy.querySelector("head") ??
    copy.insertBefore(document.createElement("head"), copy.firstChild);
  const style = document.createElement("style");
  // A picture has nothing to scroll by, in any browser's scroll bars.
  style.textContent = `${faces.join("\n")}\n${css}\n*{scrollbar-width:none!important}*::-webkit-scrollbar{display:none!important}`;
  head.append(style);
  copy.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");
  copy.style.width = `${box.width}px`;
  copy.style.height = `${box.height}px`;
  // The page's own address goes, so the picture names no server: its links stay as paths.
  const dom = new XMLSerializer()
    .serializeToString(copy)
    .replaceAll(location.origin, "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${box.width}" height="${box.height}" viewBox="0 0 ${box.width} ${box.height}"><desc>${escapeXml(desc)}</desc><foreignObject x="0" y="0" width="${box.width}" height="${box.height}">${dom}</foreignObject></svg>`;
  return {
    svg,
    bytes: {
      dom: dom.length - css.length - fontBytes,
      css: css.length,
      fonts: fontBytes,
    },
  };
}

/**
 * An expression for the DevTools protocol's `Runtime.evaluate` (with `awaitPromise`), whose value
 * is the page's `Snapshot`.
 */
export function pageScript(options: SnapshotOptions): string {
  const parts = [
    splitSelectors,
    stripPseudo,
    viewportUnits,
    rootSelector,
    balanced,
    scopeShadowSelector,
    cssUrls,
    dropShadows,
    backgroundPlacement,
    fontWeights,
    escapeXml,
    snapshot,
  ].map((fn) => fn.toString());
  return `(() => {\n${parts.join("\n")}\nreturn snapshot(${JSON.stringify(options)});\n})()`;
}
