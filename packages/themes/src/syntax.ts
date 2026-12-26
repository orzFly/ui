import { hexOf, type Lab, srgb } from "./rgb.ts";
import { reads, settled } from "./settle.ts";
import {
  CHANGES,
  type Change,
  changeGroundsOf,
  type SurfaceTokens,
  surfacesOf,
} from "./surfaces.ts";
import { labOfValue } from "./tag.ts";
import type {
  ColorScheme,
  SyntaxRoles,
  TextMateTheme,
  Tokens,
} from "./types.ts";

/**
 * The syntax theme a side that names none is drawn in: pierre's own pair, by name, whose
 * light and dark halves go with the scheme of the side.
 */
export const DEFAULT_SYNTAX = {
  light: "pierre-light",
  dark: "pierre-dark",
} as const satisfies Record<ColorScheme, string>;

/** The key pierre reads the icon of a changed file from. */
const MODIFIED = "gitDecoration.modifiedResourceForeground";

/**
 * The icon of a changed file where a syntax theme names no colour for it: the two blues pierre
 * falls back on, the light one, #009fff, stepped to 3:1 on a card and the page of every palette
 * drawn in it, where it stood at 2.6.
 */
const PIERRE_MODIFIED = {
  light: "#0192eb",
  dark: "#69b1ff",
} as const satisfies Record<ColorScheme, string>;

/** Each role's TextMate scopes; `entity.name.tag` reads as a keyword in markup. */
const SCOPES: Record<keyof SyntaxRoles, string[]> = {
  keyword: ["keyword", "storage", "keyword.operator", "entity.name.tag"],
  string: ["string", "string.regexp"],
  constant: [
    "constant.numeric",
    "constant.language",
    "variable.other.constant",
  ],
  function: ["entity.name.function", "support.function"],
  type: ["entity.name.type", "support.type", "entity.other.inherited-class"],
  property: [
    "variable.other.property",
    "meta.object-literal.key",
    "support.type.property-name",
    "entity.other.attribute-name",
  ],
  parameter: ["variable.parameter"],
};

/**
 * A palette's own syntax theme: one rule per role, comments and punctuation
 * in the page's muted foreground, everything else in its foreground.
 */
export function textMateTheme(
  name: string,
  scheme: ColorScheme,
  roles: SyntaxRoles,
  page: Pick<Tokens, "foreground" | "background" | "muted-foreground">,
): TextMateTheme {
  return {
    name,
    type: scheme,
    colors: {
      "editor.foreground": page.foreground,
      "editor.background": page.background,
      [MODIFIED]: PIERRE_MODIFIED[scheme],
    },
    tokenColors: [
      ...(Object.keys(SCOPES) as (keyof SyntaxRoles)[]).map((role) => ({
        scope: SCOPES[role],
        settings: { foreground: roles[role] },
      })),
      {
        scope: ["comment", "punctuation.definition.comment"],
        settings: {
          foreground: page["muted-foreground"],
          fontStyle: "italic",
        },
      },
      {
        scope: ["punctuation"],
        settings: { foreground: page["muted-foreground"] },
      },
    ],
  };
}

// The scopes go in one string, comma-separated as TextMate also takes them,
// so the table runs a few lines a colour rather than one a scope.
type Rule = [light: string, dark: string, scopes: string, fontStyle?: string];

/**
 * The token rules of pierre-light and pierre-dark, from @pierre/theme 2.1.0, which list the same
 * scopes in the same order: one row per colour, the two they draw it in noted above. Each colour is
 * stepped in OKLCH, its hue kept, darker on a light side and lighter on a dark one, until it holds
 * 4.5:1 where code sits in every palette `pierreSyntax` draws for: a card, the page, an editor's
 * field at rest and typed in, and an added or deleted line and the words changed inside one. A
 * colour that already holds is kept. As published,
 * pierre-light's keywords and comments fall short on the page, and most of its other colours on a
 * white card as well, the palest near 2:1; on a dark card pierre-dark's punctuation stands at 2.2:1
 * and its comments at 2.8.
 *
 * Pairs of its colours meet at the floor, a shade being all that told them apart: comments and
 * punctuation, a parameter with them on a dark side, and on a light one numbers and the operators
 * drawn in a brighter cyan. A scope the themes list twice sits under the colour it ends on, so the
 * rows can come in any order.
 */
const PIERRE: Rule[] = [
  // #737373 #737373
  [
    "#636363",
    "#b6b6b6",
    `comment, punctuation.definition.comment, comment markup.link,
    beginning.punctuation.definition.list.markdown.xi,
    punctuation.definition.tag.xi, markup.quote.markdown`,
  ],
  // #199f43 #5ecc71
  [
    "#00732b",
    "#5ecc71",
    `string, constant.other.symbol, punctuation.definition.string.begin,
    punctuation.definition.string.end, keyword.other.template.begin,
    keyword.other.template.end, keyword.other.substitution.begin,
    keyword.other.substitution.end,
    meta.definition.class.inherited.classes.groovy, source.ini,
    beginning.punctuation.definition.quote.markdown.xi,
    markup.inline.raw.markdown, markup.inline.raw.string.markdown,
    markup.inserted.diff,
    source.json meta.structure.dictionary.json > value.json > string.quoted.json,
    source.json meta.structure.array.json > value.json > string.quoted.json,
    source.json meta.structure.dictionary.json > value.json > string.quoted.json > punctuation,
    source.json meta.structure.array.json > value.json > string.quoted.json > punctuation`,
  ],
  // #1ca1c7 #68cdf2
  [
    "#006c88",
    "#68cdf2",
    `constant.numeric, constant.language.boolean, constant.language`,
  ],
  // #d5a910 #ffd452
  [
    "#7a5f00",
    "#ffd452",
    `constant, punctuation.definition.constant,
    variable.parameter.function.language.python,
    variable.parameter.function.python, support.constant.property.math,
    support.constant.json, support.variable.property.process,
    constant.character.format.placeholder.other.python,
    support.constant.core.rust, support.constant.ext.php,
    support.constant.std.php, support.constant.core.php,
    support.constant.parser-token.php, storage.type.haskell,
    support.constant.elm, wikiword.xi, support.constant.property-value.scss,
    support.constant.property-value.css, keyword.operator.less,
    support.constant.color.w3c-standard-color-name.css,
    support.constant.color.w3c-standard-color-name.scss,
    support.constant.font-name, inline-color-decoration rgb-value,
    less rgb-value, control.elements, markup.bold, todo.bold,
    punctuation.definition.bold.markdown, keyword.operator.quantifier.regexp,
    token.warn-token`,
  ],
  // #d5901c #ffab16
  [
    "#895900",
    "#ffab16",
    `variable.other.constant, variable.language, entity.name.type.namespace,
    entity.name.namespace, support.module.node, support.type.object.module,
    entity.name.type.module, support.constant.math,
    variable.parameter.function.language.special.self.python,
    entity.name.lifetime.rust, storage.type.annotation.java,
    storage.type.object.array.java, storage.modifier.import.java,
    storage.type.java, storage.type.generic.java, import.storage.java,
    token.storage.type.java, keyword.operator.assignment.go,
    entity.name.package.go, support.other.namespace.use.php,
    support.other.namespace.use-as.php, support.other.namespace.php,
    entity.other.alias.php, meta.interface.php, storage.type.php,
    meta.other.type.phpdoc.php, keyword.other.type.php,
    keyword.other.array.phpdoc.php, storage.type.cs, entity.name.label.cs,
    entity.name.scope-resolution.function.call,
    entity.name.scope-resolution.function.definition, entity.global.clojure,
    storage.modifier.import.groovy, support.variable.semantic.hlsl,
    support.type.swift, support.type.vb.asp, source.makefile,
    entity.name.function.xi, punctuation.definition.bold, markup.changed.diff`,
  ],
  // #d32a61 #ff678d
  [
    "#c21154",
    "#ff99ad",
    `keyword, keyword.control, storage, storage.modifier, token.storage,
    keyword.operator.new, keyword.operator.expression.instanceof,
    keyword.operator.expression.typeof, keyword.operator.expression.void,
    keyword.operator.expression.delete, keyword.operator.expression.in,
    keyword.operator.expression.of, keyword.operator.expression.keyof,
    keyword.operator.delete, keyword.operator.assignment.compound,
    keyword.operator.ternary, keyword.operator.optional,
    keyword.operator.module, punctuation.definition.template-expression.begin,
    punctuation.definition.template-expression.end,
    punctuation.section.embedded.begin, punctuation.section.embedded.end,
    punctuation.quasi.element, keyword.operator.logical.python,
    keyword.operator.sigil.rust, keyword.operator.assignment.c,
    keyword.operator.comparison.c, keyword.operator.c,
    keyword.operator.increment.c, keyword.operator.decrement.c,
    keyword.operator.bitwise.shift.c, keyword.operator.assignment.cpp,
    keyword.operator.comparison.cpp, keyword.operator.cpp,
    keyword.operator.increment.cpp, keyword.operator.decrement.cpp,
    keyword.operator.bitwise.shift.cpp, punctuation.separator.c,
    punctuation.separator.cpp, keyword.operator.sizeof.c,
    keyword.operator.sizeof.cpp, keyword.operator.instanceof.java,
    token.package.keyword, keyword.operator.arithmetic.go,
    keyword.operator.address.go, keyword.operator.error-control.php,
    keyword.operator.type.php, keyword.operator.regexp.php,
    keyword.operator.heredoc.php, keyword.operator.nowdoc.php,
    variable.other.generic-type.haskell, support.constant.edge,
    support.type.texture.hlsl, support.type.sampler.hlsl,
    support.type.object.hlsl, support.type.object.rw.hlsl, support.type.fx.hlsl,
    text.html.laravel-blade source.php.embedded.line.html entity.name.tag.laravel-blade,
    text.html.laravel-blade source.php.embedded.line.html support.constant.laravel-blade,
    constant.regexp.xi, meta.selector, emphasis md,
    markup.underline.link.markdown, markup.underline.link.image.markdown,
    token.debug-token`,
  ],
  // #a631be #d568ea
  [
    "#9f28b7",
    "#ee94ff",
    `storage.type, support.type, entity.name.type, entity.name.class,
    support.class, entity.name.type.class, variable.other.class.js,
    variable.other.class.ts, entity.name.class.identifier.namespace.type,
    entity.other.inherited-class, support.type.primitive.ts,
    support.type.builtin.ts, support.type.primitive.tsx,
    support.type.builtin.tsx, support.type.primitive`,
  ],
  // #d47628 #ffa359
  [
    "#9b4e00",
    "#ffa359",
    `variable, identifier, meta.definition.variable, variable.other.readwrite,
    meta.object-literal.key, support.variable.property,
    support.variable.object.process, support.variable.object.node,
    support.type.object.console, support.variable.dom,
    support.variable.property.dom, meta.property.object,
    variable.parameter.function.js, punctuation.section.embedded,
    variable.interpolation`,
  ],
  // #636363 #636363
  [
    "#636363",
    "#b6b6b6",
    `variable.parameter.function, function.parameter, variable.parameter,
    keyword.operator, punctuation, punctuation.separator.delimiter,
    punctuation.separator.key-value, punctuation.terminator, meta.brace,
    meta.brace.square, meta.brace.round, function.brace,
    punctuation.definition.parameters, punctuation.definition.typeparameters,
    punctuation.definition.block, punctuation.definition.tag, meta.tag.tsx,
    meta.tag.jsx, meta.tag.js, meta.tag.ts, meta.template.expression,
    punctuation.separator.period.python, punctuation.separator.element.python,
    punctuation.parenthesis.begin.python, punctuation.parenthesis.end.python,
    punctuation.definition.arguments.begin.python,
    punctuation.definition.arguments.end.python,
    punctuation.separator.arguments.python,
    punctuation.definition.list.begin.python,
    punctuation.definition.list.end.python, storage.modifier.lifetime.rust,
    keyword.operator.misc.rust,
    punctuation.section.block.begin.bracket.curly.cpp,
    punctuation.section.block.end.bracket.curly.cpp,
    punctuation.terminator.statement.c,
    punctuation.section.block.begin.bracket.curly.c,
    punctuation.section.block.end.bracket.curly.c,
    punctuation.section.parens.begin.bracket.round.c,
    punctuation.section.parens.end.bracket.round.c,
    punctuation.section.parameters.begin.bracket.round.c,
    punctuation.section.parameters.end.bracket.round.c, variable.c,
    punctuation.section.block.begin.java, punctuation.section.block.end.java,
    punctuation.definition.method-parameters.begin.java,
    punctuation.definition.method-parameters.end.java,
    meta.method.identifier.java, punctuation.section.method.begin.java,
    punctuation.section.method.end.java, punctuation.terminator.java,
    punctuation.section.class.begin.java, punctuation.section.class.end.java,
    punctuation.section.inner-class.begin.java,
    punctuation.section.inner-class.end.java, meta.method-call.java,
    punctuation.section.class.begin.bracket.curly.java,
    punctuation.section.class.end.bracket.curly.java,
    punctuation.section.method.begin.bracket.curly.java,
    punctuation.section.method.end.bracket.curly.java,
    punctuation.separator.period.java, punctuation.bracket.angle.java,
    punctuation.definition.annotation.java, meta.method.body.java,
    token.variable.parameter.java, token.package,
    punctuation.section.array.begin.php, punctuation.section.array.end.php,
    punctuation.definition.parameters.begin.bracket.round.php,
    punctuation.definition.parameters.end.bracket.round.php,
    punctuation.separator.delimiter.php, punctuation.section.scope.begin.php,
    punctuation.section.scope.end.php, punctuation.terminator.expression.php,
    punctuation.definition.arguments.begin.bracket.round.php,
    punctuation.definition.arguments.end.bracket.round.php,
    punctuation.definition.storage-type.begin.bracket.round.php,
    punctuation.definition.storage-type.end.bracket.round.php,
    punctuation.definition.array.begin.bracket.round.php,
    punctuation.definition.array.end.bracket.round.php,
    punctuation.definition.begin.bracket.round.php,
    punctuation.definition.end.bracket.round.php,
    punctuation.definition.begin.bracket.curly.php,
    punctuation.definition.end.bracket.curly.php,
    punctuation.definition.section.switch-block.end.bracket.curly.php,
    punctuation.definition.section.switch-block.start.bracket.curly.php,
    punctuation.definition.section.switch-block.begin.bracket.curly.php,
    function.parameter.ruby, function.parameter.cs, invalid.xi,
    punctuation.separator.list.comma.css, support.type.property-name,
    support.constant.property-value, meta.tag,
    invalid.illegal.bad-ampersand.html, markup.heading.setext,
    punctuation.definition.block.sequence.item.yaml, block.scope.end,
    block.scope.begin`,
  ],
  // #693acf #9d6afb
  [
    "#693acf",
    "#c1a9ff",
    `support.function, entity.name.function, meta.function-call, meta.require,
    support.function.any-method, variable.function,
    keyword.other.special-method, support.function.console,
    keyword.operator.expression.import, support.type.type.flowtype,
    meta.function-call.generic.python, meta.function.decorator.python,
    support.function.std.rust, meta.method.java, meta.function-call.php,
    meta.function-call.object.php, meta.function-call.static.php,
    entity.name.goto-label.php, support.other.php, meta.method.groovy,
    constant.character.xi, accent.xi,
    markup.heading punctuation.definition.heading, entity.name.section,
    string.other.link.title.markdown, string.other.link.description.markdown,
    meta.diff.header.from-file, meta.diff.header.to-file,
    punctuation.definition.from-file.diff, punctuation.definition.to-file.diff,
    token.info-token`,
  ],
  // #08c0ef #08c0ef
  [
    "#006c88",
    "#1ec5f4",
    `keyword.operator.logical, keyword.operator.bitwise,
    keyword.operator.channel, keyword.operator.arithmetic,
    keyword.operator.comparison, keyword.operator.relational,
    keyword.operator.increment, keyword.operator.decrement,
    keyword.operator.assignment, keyword.operator.assignment.compound.js,
    keyword.operator.assignment.compound.ts, support.type.object.dom,
    support.type.python, support.token.decorator.python,
    meta.function.decorator.identifier.python, support.type.posix-reserved.c,
    support.type.posix-reserved.cpp, keyword.operator.logical.php,
    keyword.operator.bitwise.php, keyword.operator.arithmetic.php,
    keyword.operator.comparison.php, support.type.prelude.elm,
    constant.keyword.clojure, constant.language.symbol.ruby,
    constant.language.symbol.elixir, entity.name.class.xi, keyword.control.xi,
    keyword.operator.css, keyword.operator.scss,
    support.type.vendored.property-name.css, support.type.property-name.css,
    entity.other.attribute-name.pseudo-element,
    entity.other.attribute-name.pseudo-class, rgb-value,
    source.json meta.structure.dictionary.json > constant.language.json,
    source.json meta.structure.array.json > constant.language.json`,
  ],
  // #1a85d4 #69b1ff
  [
    "#0066a9",
    "#7dbbff",
    `meta.decorator, meta.decorator punctuation.decorator,
    entity.name.function.decorator, punctuation.definition.decorator`,
  ],
  // #d5512f #ff855e
  [
    "#b6340c",
    "#ff9e7f",
    `support.variable.magic.python, variable.language.rust, meta.function.c,
    meta.function.cpp, source.java, meta.definition.variable.name.java,
    variable.other.class.php, entity.name.variable.local.cs,
    punctuation.definition.delayed.unison,
    punctuation.definition.list.begin.unison,
    punctuation.definition.list.end.unison,
    punctuation.definition.ability.begin.unison,
    punctuation.definition.ability.end.unison,
    punctuation.operator.assignment.as.unison,
    punctuation.separator.pipe.unison, punctuation.separator.delimiter.unison,
    punctuation.definition.hash.unison, meta.symbol.clojure,
    meta.arguments.coffee, variable.parameter.function.coffee,
    meta.definition.variable.name.groovy, text.variable, text.bracketed,
    meta.scope.prerequisites.makefile,
    constant.character.character-class.regexp.xi, selector.sass,
    entity.name.tag, constant.character.entity, markup.heading,
    entity.name.section.markdown, punctuation.definition.heading.markdown,
    markup.heading.setext.1.markdown, markup.heading.setext.2.markdown,
    punctuation.definition.metadata.markdown,
    punctuation.definition.list.begin.markdown,
    punctuation.definition.list.markdown,
    beginning.punctuation.definition.list.markdown,
    punctuation.definition.string.begin.markdown,
    punctuation.definition.string.end.markdown, keyword.other.unit,
    markup.deleted.diff, constant.other.character-class.regexp,
    source.json meta.structure.dictionary.json > string.quoted.json,
    source.json meta.structure.dictionary.json > string.quoted.json > punctuation.string,
    support.type.property-name.json,
    support.type.property-name.json punctuation`,
  ],
  // #0a0a0a #fafafa
  [
    "#0a0a0a",
    "#fafafa",
    `invalid.illegal.non-null-typehinted.php, constant.other.color.rgb-value.xi,
    token.error-token, invalid.illegal, invalid.broken, invalid.deprecated,
    invalid.unimplemented`,
  ],
  // #18a46c #60d199
  [
    "#007148",
    "#60d199",
    `entity.other.attribute-name.class.css, entity.other.attribute-name`,
    "normal",
  ],
  // #693acf #9d6afb
  ["#693acf", "#c1a9ff", `entity.other.attribute-name.id`, "normal"],
  // #d32a61 #ff678d
  [
    "#c21154",
    "#ff99ad",
    `markup.italic, punctuation.definition.italic, todo.emphasis`,
    "italic",
  ],
  // #17a5af #64d1db
  ["#006e76", "#64d1db", `string.regexp`],
  // #16a994 #61d5c0
  ["#007062", "#61d5c0", `constant.character.escape`],
];

/**
 * The syntax of one side of the library's own palettes: pierre's for that side, held to the floor.
 * pierre takes a diff's green and red from the theme, or else its own brighter pair, so the
 * palette's, which are pierre's, go in too, and the blue of a changed file's icon with them.
 */
export function pierreSyntax(
  name: string,
  scheme: ColorScheme,
  page: Pick<
    Tokens,
    "foreground" | "background" | "diff-addition" | "diff-deletion"
  >,
): TextMateTheme {
  return {
    name,
    type: scheme,
    colors: {
      "editor.foreground": page.foreground,
      "editor.background": page.background,
      "gitDecoration.addedResourceForeground": page["diff-addition"],
      "gitDecoration.deletedResourceForeground": page["diff-deletion"],
      [MODIFIED]: PIERRE_MODIFIED[scheme],
    },
    tokenColors: PIERRE.map(([light, dark, scopes, fontStyle]) => {
      const foreground = scheme === "light" ? light : dark;
      return {
        scope: scopes.split(/,\s*/),
        settings:
          fontStyle === undefined ? { foreground } : { foreground, fontStyle },
      };
    }),
  };
}

/** WCAG AA for text, which code is at its size. */
const TEXT = 4.5;
/** And for an icon. */
const MARK = 3;

/** Steps a syntax theme's colours to where they read on one palette's grounds. */
export interface SyntaxInk {
  /** The grounds it steps for, in one word: two palettes with the same ones share a stepped theme. */
  readonly grounds: string;
  /** The colour, stepped as far as it has to be, or as written where it holds. */
  readonly of: (colour: string) => string;
  /** The same for the colour of an icon in a file's header, held to 3:1 on a block and the page. */
  readonly mark: (colour: string) => string;
}

/** Steps a colour until `holds`, each once. */
function stepper(
  scheme: ColorScheme,
  holds: (lab: Lab) => boolean,
): (colour: string) => string {
  const stepped = new Map<string, string>();
  return (colour) => {
    let ink = stepped.get(colour);
    if (ink === undefined) {
      const held = settled(colour, scheme, holds);
      // In hex, as the highlighter that reads a syntax theme takes it.
      ink = held === colour ? colour : hexOf(srgb(labOfValue(held)));
      stepped.set(colour, ink);
    }
    return ink;
  };
}

/**
 * The grounds of a diff's lines and changed words, on a block and on the page, where an app may put
 * a diff of its own; none where the diff's colours are in no form read here.
 */
function changedGrounds(
  tokens: SurfaceTokens & Pick<Tokens, Change>,
  scheme: ColorScheme,
): Lab[] {
  try {
    const { block, paper } = surfacesOf(tokens, scheme);
    return [block, paper].flatMap((ground) => {
      const on = changeGroundsOf(tokens, scheme, ground);
      return CHANGES.flatMap((change) => [on[change].line, on[change].word]);
    });
  } catch {
    return [];
  }
}

/**
 * What steps a syntax colour to where it reads on every ground a side draws code on: a block, the
 * page, an editor's field at rest and typed in, which on a light side is a block and on a dark
 * one the groove, and in a diff a changed line and the words changed inside it. Its hue is kept.
 *
 * A theme drawn for its own page may fall short here: on a dark side a block is lighter than the
 * page the theme was made for, and what stood at 3:1 there stands at 2.
 */
export function syntaxInk(
  tokens: SurfaceTokens & Pick<Tokens, Change>,
  scheme: ColorScheme,
): SyntaxInk {
  const { block, paper, field, groove } = surfacesOf(tokens, scheme);
  const grounds = [
    block,
    paper,
    field,
    ...(scheme === "dark" ? [groove] : []),
    ...changedGrounds(tokens, scheme),
  ];
  return {
    grounds: grounds.map((ground) => hexOf(srgb(ground)).slice(1)).join(""),
    of: stepper(scheme, reads(TEXT, grounds)),
    mark: stepper(scheme, reads(MARK, [block, paper])),
  };
}

/** A token rule as a bundled theme writes one. */
interface SyntaxRule {
  scope?: string | readonly string[];
  settings?: { foreground?: string; background?: string; fontStyle?: string };
}

/** A plain hex colour in its six digits, and nothing for any other. */
function plainHex(colour: string | undefined): string | undefined {
  const hex = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(colour ?? "")?.[1];
  if (hex === undefined) return undefined;
  return `#${hex.length === 3 ? hex.replace(/./g, "$&$&") : hex}`;
}

/**
 * `theme` with each of its colours as `ink` gives it, under `name`. A colour that brings a ground of
 * its own is left as it is, as is what is no plain hex colour. What pierre draws the icon of a
 * changed file in is held as well: the colour the theme names for it, or else its terminal's blue,
 * as pierre picks it.
 */
export function settledSyntax<
  T extends {
    name?: string;
    type?: string;
    colors?: Readonly<Record<string, string | undefined>>;
    tokenColors?: readonly SyntaxRule[];
    /** Where shiki keeps the rules of a theme it has read. */
    settings?: readonly SyntaxRule[];
  },
>(theme: T, ink: SyntaxInk, name = theme.name): T {
  const held = (rule: SyntaxRule): SyntaxRule => {
    const { foreground, background } = rule.settings ?? {};
    const hex = plainHex(foreground);
    if (hex === undefined || background !== undefined) return rule;
    return { ...rule, settings: { ...rule.settings, foreground: ink.of(hex) } };
  };
  const modified =
    theme.colors?.[MODIFIED] ??
    theme.colors?.["terminal.ansiBlue"] ??
    PIERRE_MODIFIED[theme.type === "light" ? "light" : "dark"];
  const hex = plainHex(modified);
  return {
    ...theme,
    name,
    colors: {
      ...theme.colors,
      [MODIFIED]: hex === undefined ? modified : ink.mark(hex),
    },
    ...(theme.tokenColors && { tokenColors: theme.tokenColors.map(held) }),
    ...(theme.settings && { settings: theme.settings.map(held) }),
  };
}
