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
type Rule = [foreground: string, scopes: string, fontStyle?: string];

/**
 * pierre-light's token rules, from @pierre/theme 2.1.0, one row per colour, the colour
 * pierre-light draws it in noted above. Each colour is darkened in OKLCH, its hue kept, until it
 * holds 4.5:1 where code sits in every palette `pierreLightSyntax` draws for: the page, a card
 * and a popover, and an added or deleted line's tint over each, as the palette's muted text does.
 * A changed word's deeper tint is left out, as it is for the muted text, and a colour that already
 * holds is kept. As published, its keywords and comments fall short on the page, and most of its
 * other colours on a white card as well, the palest near 2:1.
 *
 * Two pairs of its colours meet at the floor, a shade being all that told them apart: comments
 * and punctuation, and numbers and the operators drawn in a brighter cyan. A scope it lists twice
 * sits under the colour it ends on, so the rows can come in any order.
 */
const PIERRE_LIGHT: Rule[] = [
  // #737373
  [
    "#636363",
    `comment, punctuation.definition.comment, comment markup.link,
    beginning.punctuation.definition.list.markdown.xi,
    punctuation.definition.tag.xi, markup.quote.markdown`,
  ],
  // #199f43
  [
    "#00732b",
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
  // #1ca1c7
  ["#006c88", `constant.numeric, constant.language.boolean, constant.language`],
  // #d5a910
  [
    "#7a5f00",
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
  // #d5901c
  [
    "#895900",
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
  // #d32a61
  [
    "#c21154",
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
  // #a631be
  [
    "#a029b8",
    `storage.type, support.type, entity.name.type, entity.name.class,
    support.class, entity.name.type.class, variable.other.class.js,
    variable.other.class.ts, entity.name.class.identifier.namespace.type,
    entity.other.inherited-class, support.type.primitive.ts,
    support.type.builtin.ts, support.type.primitive.tsx,
    support.type.builtin.tsx, support.type.primitive`,
  ],
  // #d47628
  [
    "#9b4e00",
    `variable, identifier, meta.definition.variable, variable.other.readwrite,
    meta.object-literal.key, support.variable.property,
    support.variable.object.process, support.variable.object.node,
    support.type.object.console, support.variable.dom,
    support.variable.property.dom, meta.property.object,
    variable.parameter.function.js, punctuation.section.embedded,
    variable.interpolation`,
  ],
  // #636363
  [
    "#636363",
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
  // #693acf
  [
    "#693acf",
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
  // #08c0ef
  [
    "#006c88",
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
  // #1a85d4
  [
    "#0066a9",
    `meta.decorator, meta.decorator punctuation.decorator,
    entity.name.function.decorator, punctuation.definition.decorator`,
  ],
  // #d5512f
  [
    "#b6340c",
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
  // #0a0a0a
  [
    "#0a0a0a",
    `invalid.illegal.non-null-typehinted.php, constant.other.color.rgb-value.xi,
    token.error-token, invalid.illegal, invalid.broken, invalid.deprecated,
    invalid.unimplemented`,
  ],
  // #18a46c
  [
    "#007249",
    `entity.other.attribute-name.class.css, entity.other.attribute-name`,
    "normal",
  ],
  // #693acf
  ["#693acf", `entity.other.attribute-name.id`, "normal"],
  // #d32a61
  [
    "#c21154",
    `markup.italic, punctuation.definition.italic, todo.emphasis`,
    "italic",
  ],
  // #17a5af
  ["#006e76", `string.regexp`],
  // #16a994
  ["#007062", `constant.character.escape`],
];

/**
 * The syntax of one of the default style's own light palettes: pierre-light, held to the floor.
 * pierre takes a diff's green and red from the theme, or else its own brighter pair, so the
 * palette's, which are pierre-light's, go in too.
 */
export function pierreLightSyntax(
  name: string,
  page: Pick<
    Tokens,
    "foreground" | "background" | "diff-addition" | "diff-deletion"
  >,
): TextMateTheme {
  return {
    name,
    type: "light",
    colors: {
      "editor.foreground": page.foreground,
      "editor.background": page.background,
      "gitDecoration.addedResourceForeground": page["diff-addition"],
      "gitDecoration.deletedResourceForeground": page["diff-deletion"],
    },
    tokenColors: PIERRE_LIGHT.map(([foreground, scopes, fontStyle]) => ({
      scope: scopes.split(/,\s*/),
      settings:
        fontStyle === undefined ? { foreground } : { foreground, fontStyle },
    })),
  };
}
