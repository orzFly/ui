import guideText from "@orz/fixtures/attachment/guide.md?raw";
import { file, group, resolve, textFile } from "@orz/fixtures/files.ts";
import { SIZED_LOOKUP, SLOW_LOOKUP } from "@orz/fixtures/lookup.ts";
import { FLOWED_EML } from "@orz/fixtures/mail.ts";
import { ATTACHMENT_RENDERERS } from "@orz/fixtures/renderers.ts";
import { Avatar, AvatarFallback, AvatarImage } from "@orz/ui/components/avatar";
import { Badge } from "@orz/ui/components/badge";
import { Button } from "@orz/ui/components/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@orz/ui/components/card";
import { InlineCode } from "@orz/ui/components/inline-code";
import { Kbd } from "@orz/ui/components/kbd";
import { LinkChip } from "@orz/ui/components/link-chip";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@orz/ui/components/table";
import { TextLink } from "@orz/ui/components/text-link";
import { codeContent, FenceFrame } from "@orz/ui-code";
import type { ContentRenderer, ContentSource } from "@orz/ui-content";
import {
  AttachmentLinkDownload,
  ContentDownload,
  ContentFrame,
  ContentHeader,
  ContentName,
  DeletedAttachmentMark,
  MissingAttachmentMark,
  PendingAttachmentMark,
} from "@orz/ui-content/attachment";
import {
  attachmentLinks,
  externalLinks,
  type FileResolver,
  imagePairs,
  Markdown,
  type MarkdownPlugin,
  MarkdownPluginsContext as MarkdownPluginsContextView,
  markdownContent,
  markdownEmbeds,
} from "@orz/ui-markdown";
import {
  rehypeSourceLines,
  SOURCE_LINE_ATTR,
} from "@orz/ui-markdown/lib/rehype-source-lines";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { CircleDotIcon, FileTextIcon } from "lucide-react";
import { type ReactElement, type ReactNode, useContext, useState } from "react";
import { expect, fn } from "storybook/test";
import { withRenderers, withViewer, withWidth } from "./decorators.tsx";

const GFM = `# Release notes

A paragraph with **bold**, *italic*, ~~struck~~ and \`inline code\`, plus a
[link](https://example.com) and an autolink: https://example.com/docs.

## Lists

- Plain item
- Nested:
  - second level
    - third level
1. First
2. Second

- [x] Write the parser
- [ ] Ship it

## Table

| Setting | Default | Notes |
|:--|:-:|--:|
| \`retries\` | 3 | per request |
| \`timeout\` | 30s | wall clock |
| \`verbose\` | off | logs every step |

## Quote and rule

> Quotes keep the muted tone,
> across lines.

---

\`\`\`ts
export function add(a: number, b: number): number {
  return a + b;
}
\`\`\`

    an indented block is a code block too
`;

const FRONTMATTER_YAML = `---
title: Weekly sync
owner: alice
tags: [planning, notes]
meta:
  room: 3
  remote: yes
---

The frontmatter above renders as a two-column table. Each value is the
source slice, never parsed, so the nested \`meta\` keeps its indentation.
`;

const FRONTMATTER_TOML = `+++
[release]
name = "bot-one"
version = "1.2.0"
draft = false
+++

TOML frontmatter reads the same way; the section header gets a full-width row.
`;

const DETAILS = `<details>
<summary>Closed fold</summary>

Markdown **inside** the fold renders as usual.

\`\`\`sh
echo "a fence inside a fold"
\`\`\`

</details>

<details open>
<summary>Open fold</summary>

- one
- two

<details>
<summary>Nested</summary>

Folds nest.

</details>

</details>
`;

const UNSAFE = `Raw HTML is shown as what was typed: <b>not bold</b>, <span style="color:red">not red</span>.

<script>alert("never runs")</script>

<details onclick="alert(1)">
<summary>an open tag with an attribute is not a fold</summary>
</details>

Links whose protocol is refused show their source:
[click me](javascript:alert(1)) and ![image](data:image/png;base64,AAAA).

A plain [https link](https://example.com) still works.
`;

const BAND_COMPONENTS: MarkdownPlugin["components"] = {
  h2: ({ Next, ...props }) => (
    <div className="border-s-4 border-primary ps-3">
      <Next {...props} />
    </div>
  ),
};

/** Wraps every h2 in a bordered band, and puts a caption over every code block. */
const decorate: MarkdownPlugin = {
  name: "decorate",
  components: BAND_COMPONENTS,
  fence: ({ Next, ...props }) => (
    <div>
      <div className="mb-1 text-muted-foreground text-ui-sm">
        {props.lang ?? "plain text"}
      </div>
      <Next {...props} />
    </div>
  ),
};
const DECORATED = [decorate];

const PLUGIN_DEMO = `## A wrapped heading

The plugin above wraps every \`h2\` and every code block; \`Next\` draws the
element the way it would have been drawn without it.

\`\`\`json
{ "wrapped": true }
\`\`\`

## Another heading

    indented code has no language
`;

const gutterClass =
  "w-10 shrink-0 pt-0.5 text-end font-mono text-muted-foreground text-ui-sm select-none";

/** The `data-loc` stamp `rehypeSourceLines` puts on a block, as a gutter beside it. */
const stamped = (props: object) =>
  String((props as Record<string, unknown>)[SOURCE_LINE_ATTR] ?? "");

/** Shows every paragraph's, heading's and code block's source lines in a gutter. */
const SOURCE_LINES: MarkdownPlugin = {
  name: "source-lines",
  rehypePlugins: [rehypeSourceLines],
  components: {
    p: ({ Next, ...props }) => (
      <div className="flex gap-3">
        <span className={gutterClass}>{stamped(props)}</span>
        <Next {...props} />
      </div>
    ),
    h2: ({ Next, ...props }) => (
      <div className="flex items-baseline gap-3">
        <span className={gutterClass}>{stamped(props)}</span>
        <Next {...props} />
      </div>
    ),
  },
  // A fence's stamp arrives parsed, as `loc`; it is null without rehypeSourceLines.
  fence: ({ Next, ...props }) => (
    <div className="flex gap-3">
      <span className={gutterClass}>
        {props.loc === null ? "" : `${props.loc.start}-${props.loc.end}`}
      </span>
      <div className="min-w-0 flex-1">
        <Next {...props} />
      </div>
    </div>
  ),
};
const SOURCE_LINES_LIST = [SOURCE_LINES];

const EMBED_PLUGINS = [
  markdownEmbeds({ resolve }),
  attachmentLinks({ resolve }),
];
const LINK_PLUGINS = [
  attachmentLinks({
    resolve,
    action: (file) => <AttachmentLinkDownload file={file} />,
  }),
];
const PAIR_PLUGINS = [
  imagePairs({ resolve }),
  markdownEmbeds({ resolve }),
  attachmentLinks({ resolve }),
];

const PAIRS_DOC = `The settings screen gained a field, and Save moved:

![v1](files/settings-before.svg) → ![v2](files/settings-after.svg)

Joined by \`->\` and named by their files, the two are Before and After:

![settings-before.svg](files/settings-before.svg) -> ![settings-after.svg](files/settings-after.svg)

In a sentence, ![v1](files/settings-before.svg) → ![v2](files/settings-after.svg) stay two images.

Files that are no pictures are drawn as they are anywhere else:

![before](files/pause.diff) → ![after](files/fetch-task.ts)
`;

const MAIL = textFile("report.eml", "message/rfc822", FLOWED_EML);

/** `files/untyped/<name>` says nothing of a file's kind until it is looked up. */
const UNTYPED = /^files\/untyped\/(.+)$/;
const KIND_FILES: FileResolver = {
  resolve: (href) => {
    if (href === "files/report.eml") return MAIL;
    const untyped = UNTYPED.exec(href);
    return untyped === null
      ? resolve(href)
      : { kind: "file", name: "attachment", url: `#${untyped[1]}` };
  },
  useSource: (href, source) => {
    const untyped = UNTYPED.exec(href);
    return untyped === null ? source : resolve(`files/${untyped[1]}`);
  },
};
const KIND_PLUGINS = [
  imagePairs(KIND_FILES),
  markdownEmbeds(KIND_FILES),
  attachmentLinks(KIND_FILES),
];

const KINDS_DOC = [
  ["Pictures", "settings-before.svg", "settings-after.svg"],
  ["Code", "fetch-task.ts", "pause.diff"],
  ["Markdown", "appendix.md", "chapter.md"],
  ["PDF", "paper.pdf", "paper.pdf"],
  ["Audio", "tone.ogg", "tone.ogg"],
  ["Video", "clip.webm", "clip.webm"],
  ["Mail", "report.eml", "report.eml"],
  ["Archives, which nothing draws", "bundle.zip", "bundle.zip"],
  ["A picture and a file", "settings-before.svg", "fetch-task.ts"],
  ["A file and a picture", "bundle.zip", "settings-after.svg"],
  [
    "Pictures known by their lookup",
    "untyped/settings-before.svg",
    "untyped/settings-after.svg",
  ],
  [
    "A picture and a file known by their lookup",
    "untyped/settings-before.svg",
    "untyped/bundle.zip",
  ],
]
  .map(
    ([kind, before, after]) =>
      `${kind}:\n\n![before](files/${before}) → ![after](files/${after})\n`,
  )
  .join("\n");
const EXTERNAL_PLUGINS = [attachmentLinks({ resolve }), externalLinks()];

const EXTERNAL_DOC = `Read [the guide](files/guide.md) here, or [the spec](https://example.com/spec)
and the [GFM reference](https://github.github.com/gfm/) in a new tab. A [link to this
page](#top) and [mail](mailto:noreply@example.com) stay where they are.`;
const ATTACHMENTS = [
  withViewer({ group }),
  withRenderers(...ATTACHMENT_RENDERERS),
];

const LINKS_DOC =
  "See [the guide](files/guide.md), [the logo](files/logo.svg), [the archive](files/bundle.zip) and [an outside page](https://example.com).";

const LOOKUP_PLUGINS = [
  imagePairs(SLOW_LOOKUP),
  markdownEmbeds(SLOW_LOOKUP),
  attachmentLinks(SLOW_LOOKUP),
];

const LOOKUP_DOC = `Read [the appendix](files/appendix.md) before tagging; [the old plan](files/missing/plan.md) it replaced is gone. The new mark: ![mark](files/sprite.png)

![](files/appendix.md)

![v1](files/settings-before.svg) → ![v2](files/settings-after.svg)

The first logo, ![logo](files/deleted/logo.svg), and its notes, ![](files/missing/logo-notes.md), are not coming back.
`;

const DIMENSIONS_PLUGINS = [
  imagePairs(SIZED_LOOKUP),
  markdownEmbeds(SIZED_LOOKUP),
];

const DIMENSIONS_DOC = `The new mark, and the screen it goes on:

![logo](files/logo.svg)

![v1](files/settings-before.svg) → ![v2](files/settings-after.svg)

Nothing below them moves when they arrive.
`;

const HEADING_DOC = `# Release 0.4

Everything between the branch cut and the tag. The team's release guide, as it stands:

![release guide](files/guide.md)
`;

const HEADING_SNIPPET = `import { Markdown, markdownEmbeds } from "@orz/ui-markdown";

const plugins = [markdownEmbeds({ resolve })];

// \`#\` is an h2 here, and the guide's own \`#\` an h3.
<Markdown headingLevel={2} plugins={plugins}>{source}</Markdown>`;

const BREAKS_DOC = `Merged, thanks. Two things before the release:
- the appendix still lists the old kinds
- Save moved, so the screenshots need redoing

The appendix as it stands:
![appendix](files/appendix.md)
I will update it tomorrow.

![v1](files/settings-before.svg)
→ ![v2](files/settings-after.svg)
`;

const BREAKS_SNIPPET = `import { imagePairs, Markdown, markdownEmbeds } from "@orz/ui-markdown";

const plugins = [imagePairs({ resolve }), markdownEmbeds({ resolve })];

// A comment, typed into a box: each newline its author typed is a line break.
<Markdown breaks plugins={plugins}>{comment}</Markdown>`;

/** In-memory documents, addressed as `files/<name>`: react-markdown refuses a `file:` URL. */
const FILES: Record<string, string> = {
  "overview.md": `## Overview

This document is embedded in the page. It embeds one more:

![details](files/details.md)

\`\`\`ts
// Fences still render at any depth: inline sources are never limited.
const depth = 1;
\`\`\`
`,
  "details.md": `## Details

This document embeds the overview again, which would never end without a
depth limit:

![overview](files/overview.md)
`,
  "context.md": `# Embedded

This document is drawn by \`markdownContent\` inside the page's \`<Markdown>\`,
so it takes the page's plugins rather than its own:

\`\`\`plugins
\`\`\`
`,
};

const LOADS = new Map(
  Object.entries(FILES).map(([name, text]) => [
    name,
    // A short delay, so the loading state is visible.
    () =>
      new Promise<string>((resolve) => setTimeout(() => resolve(text), 300)),
  ]),
);

function resolveFile(href: string): ContentSource | null {
  if (!href.startsWith("files/")) return null;
  const name = href.slice("files/".length);
  const load = LOADS.get(name);
  if (load === undefined) return null;
  return { kind: "file", name, url: `#${name}`, load };
}

/** Prints the plugins of the `<Markdown>` it is drawn in, for a fence tagged `plugins`. */
const pluginNames: ContentRenderer = {
  name: "plugin-names",
  accepts: (source) => source.kind === "inline" && source.lang === "plugins",
  Component: () => {
    const plugins = useContext(MarkdownPluginsContextView);
    return (
      <p className="font-mono text-ui">
        plugins: {plugins?.map((p) => p.name).join(", ") ?? "none"}
      </p>
    );
  },
};

/** `decorate`'s heading band, with no fence caption. */
const band: MarkdownPlugin = { name: "band", components: BAND_COMPONENTS };

/** The source-line gutter, on the page's own document alone. */
const hostLines: MarkdownPlugin = { ...SOURCE_LINES, inherited: false };

const CONTEXT_PLUGINS = [
  band,
  markdownEmbeds({ resolve: resolveFile }),
  hostLines,
];
const CONTEXT_RENDERERS = withRenderers(
  pluginNames,
  markdownContent(),
  codeContent,
);

const CONTEXT_DOC = `## Host

\`\`\`plugins
\`\`\`

![context](files/context.md)
`;

const CYCLE_PLUGINS = [markdownEmbeds({ resolve: resolveFile })];

/**
 * Stands in for an attachment card: frames every file embedded in a document and hands it to
 * `Next`, so the story shows where each embedded document begins.
 */
const card: ContentRenderer = {
  name: "card",
  accepts: (source, placement) =>
    source.kind === "file" && placement === "document",
  Component: ({ Next, ...props }) => (
    <Card className="my-2">
      <CardHeader>
        <CardTitle>
          {props.source.kind === "file" ? props.source.name : null}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Next {...props} />
      </CardContent>
    </Card>
  ),
};

const EMBED_RENDERERS = withRenderers(card, markdownContent(), codeContent);

const EMBED_DEMO = `# A document that embeds another

The image below resolves to \`overview.md\`, so it is drawn as a document,
and its paragraph becomes a \`div.orz-markdown-paragraph\`.

![overview](files/overview.md)

An address that does not resolve stays an image:
![missing](https://example.com/missing.png)
`;

const MATRIX_DOC = `+++
[release]
name = "Weekly notes"
summary =
+++

# Level one

## Level two

### Level three

#### Level four

##### Level five

###### Level six

A paragraph with **bold**, *italic*, ~~struck~~ and \`inline code\`, a [link in the page](#top)
and a [link to another site](https://example.com/spec).

- Disc
  - Circle
    - Square
  - Circle, second
- Disc, second
  1. Numbered in a disc

1. One
   - Circle in a number
     - Square in a number
2. Two
   1. Numbered in a number

- [x] Done
- [ ] Not done

> A quote.

---

| Setting | Default |
| --- | --: |
| retries | 3 |
| timeout | 30 |
| verbose | off |
| colour | on |

\`\`\`ts
const drawnByNoRenderer = true;
\`\`\`

    an indented block

<details>
<summary>Closed fold</summary>

Inside the closed fold.

</details>

<details open>
<summary>Open fold</summary>

Inside the open fold.

<details>
<summary>

Nested fold

</summary>

Inside the nested fold.

</details>

</details>

![A picture wider than the column](<${file("settings-before.svg").url}>)

[![A picture in a link](<${file("logo.svg").url}>)](https://example.com/logo)

An embed in the middle: ![](files/chapter.md)

An embed at the end: ![](files/appendix.md)
`;

const MATRIX_PLUGINS = [markdownEmbeds({ resolve }), externalLinks()];

/** Draws an embedded file as a block that holds its name and loads nothing. */
const nameOnly: ContentRenderer = {
  name: "name-only",
  accepts: (source) => source.kind === "file",
  Component: ({ source }) => (
    <div>{source.kind === "file" ? source.name : null}</div>
  ),
};

/** What stands in for a link in a line of text, by the link's address; each takes its words. */
const INLINE_PIECES: Record<string, (words: ReactNode) => ReactElement> = {
  "#chip-heading": (words) => (
    <LinkChip href="#chip-heading" icon={CircleDotIcon}>
      {words}
    </LinkChip>
  ),
  "#chip": (words) => (
    <LinkChip href="#chip" icon={FileTextIcon}>
      {words}
    </LinkChip>
  ),
  "#chip-framed": (words) => (
    <LinkChip href="#chip-framed" icon={FileTextIcon} boxed>
      {words}
    </LinkChip>
  ),
  "#chip-button": (words) => (
    <LinkChip asChild icon={FileTextIcon}>
      <button type="button">{words}</button>
    </LinkChip>
  ),
  "#chip-button-framed": (words) => (
    <LinkChip asChild icon={FileTextIcon} boxed>
      <button type="button">{words}</button>
    </LinkChip>
  ),
  "#chip-wrap": (words) => (
    <LinkChip href="#chip-wrap" icon={CircleDotIcon} wrap>
      {words}
    </LinkChip>
  ),
  "#chip-wrap-framed": (words) => (
    <LinkChip href="#chip-wrap-framed" icon={CircleDotIcon} wrap boxed>
      {words}
    </LinkChip>
  ),
  "#chip-in-link": (words) => (
    <a href="#chip-in-link">
      <LinkChip asChild icon={FileTextIcon}>
        <span>{words}</span>
      </LinkChip>
    </a>
  ),
  "#chip-in-summary": (words) => (
    <LinkChip href="#chip-in-summary" icon={CircleDotIcon}>
      {words}
    </LinkChip>
  ),
  "#mark-deleted": () => <DeletedAttachmentMark name="old-plan.md" />,
  "#mark-missing": () => <MissingAttachmentMark name="lost-plan.md" />,
  "#mark-pending": () => (
    <PendingAttachmentMark
      file={{ kind: "file", name: "next-plan.md", url: "#next-plan" }}
    />
  ),
  "#inline-code": (words) => <InlineCode>{words}</InlineCode>,
  "#text-link": (words) => <TextLink href="#text-link">{words}</TextLink>,
  "#kbd": (words) => <Kbd>{words}</Kbd>,
  "#avatar": (words) => (
    <Avatar size="sm" aria-label="alice">
      <AvatarImage src={file("gradient.png").url} alt="" />
      <AvatarFallback>{words}</AvatarFallback>
    </Avatar>
  ),
  "#button": (words) => <Button size="sm">{words}</Button>,
  "#button-link": (words) => (
    <Button size="sm" variant="outline" asChild>
      <a href="#button-link">{words}</a>
    </Button>
  ),
  "#button-new-tab": (words) => (
    <Button size="sm" variant="outline" asChild>
      <a href="#button-new-tab" target="_blank" rel="noopener">
        {words}
      </a>
    </Button>
  ),
  "#badge": (words) => <Badge>{words}</Badge>,
  "#badge-link": (words) => (
    <Badge variant="outline" asChild>
      <a href="#badge-link">{words}</a>
    </Badge>
  ),
  "#badge-new-tab": (words) => (
    <Badge variant="outline" asChild>
      <a href="#badge-new-tab" target="_blank" rel="noopener">
        {words}
      </a>
    </Badge>
  ),
};

/** What stands in for a paragraph that is one link, by the link's address. */
const BLOCK_PIECES: Record<string, ReactElement> = {
  "#table-data": (
    <Table aria-label="Runs">
      <TableHeader>
        <TableRow>
          <TableHead>Run</TableHead>
          <TableHead>State</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow aria-current="true">
          <TableCell>Run 1</TableCell>
          <TableCell>Open</TableCell>
        </TableRow>
        <TableRow>
          <TableCell>Run 2</TableCell>
          <TableCell>Neither</TableCell>
        </TableRow>
        <TableRow data-state="selected">
          <TableCell>Run 3</TableCell>
          <TableCell>Selected</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  ),
  "#table-prose": (
    <Table variant="prose" aria-label="Plans">
      <TableHeader>
        <TableRow>
          <TableHead>Plan</TableHead>
          <TableHead>For</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell>Small</TableCell>
          <TableCell>One reader at a time.</TableCell>
        </TableRow>
        <TableRow>
          <TableCell>Large</TableCell>
          <TableCell>A whole team.</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  ),
  // A plain <pre>, so no highlighter loads and the document's own rules for one are read.
  "#fence-frame": (
    <FenceFrame text="pnpm test" lang="sh">
      <pre>
        <code>pnpm test</code>
      </pre>
    </FenceFrame>
  ),
  "#content-frame": (
    <ContentFrame>
      <ContentHeader
        icon={<FileTextIcon />}
        name={
          <ContentName href="#plan" onOpen={fn()}>
            plan.md
          </ContentName>
        }
        meta="1 KB"
      >
        <ContentDownload name="plan.md" href="#plan-download" />
      </ContentHeader>
      <p>Inside the frame.</p>
    </ContentFrame>
  ),
};

/** Puts a component where the document has a link to one of the pieces above. */
const pieces: MarkdownPlugin = {
  name: "pieces",
  components: {
    a: ({ Next, ...props }) =>
      INLINE_PIECES[props.href ?? ""]?.(props.children) ?? <Next {...props} />,
    p: ({ Next, ...props }) => {
      const [only, ...others] = props.node?.children ?? [];
      const block =
        only?.type === "element" && others.length === 0
          ? BLOCK_PIECES[String(only.properties.href)]
          : undefined;
      return block ?? <Next {...props} />;
    },
  },
};
const PIECES_PLUGINS = [pieces];

const MATRIX_COMPONENTS_DOC = `## A heading with [Chip in a heading](#chip-heading)

Chips: [Chip](#chip), [Framed chip](#chip-framed), [Button chip](#chip-button),
[Framed button chip](#chip-button-framed) and [Chip in a link](#chip-in-link).

The wrapped ones break with the line they are in: [Wrapped chip whose label is longer than what is left of its line](#chip-wrap) and
[Wrapped framed chip whose label is longer than what is left of its line](#chip-wrap-framed).

- In a list: <details open><summary>Fold with [Chip in a summary](#chip-in-summary)</summary>Inside the fold.</details>

Marks: [deleted](#mark-deleted), [missing](#mark-missing) and [pending](#mark-pending).

Words: [--dry-run](#inline-code), [Text link](#text-link), [Esc](#kbd) and [AL](#avatar).

Buttons: [Button](#button), [Button link](#button-link) and [Button link, new tab](#button-new-tab).

Badges: [Badge](#badge), [Badge link](#badge-link) and [Badge link, new tab](#badge-new-tab).

[Data table](#table-data)

[Prose table](#table-prose)

[Fence frame](#fence-frame)

[Content frame](#content-frame)

The last paragraph.
`;

const CODE = withRenderers(codeContent);

const LONG_FENCE = Array.from(
  { length: 40 },
  (_, i) => `  step${i + 1}: run ${i + 1}`,
).join("\n");

const FENCES_DOC = `A fence that names a file is headed by it, and Download saves it:

\`\`\`yaml compose.yaml
services:
  web:
    image: nginx:1.27
\`\`\`

\`title="…"\` names one too:

\`\`\`ts title="retry.ts"
export const attempts = 3;
\`\`\`

A fence with only a language shows it, and Copy, on hover, or as a header on touch:

\`\`\`sh
pnpm install && pnpm test
\`\`\`

A long one is cut, with a bar to show all of it:

\`\`\`yaml
pipeline:
${LONG_FENCE}
\`\`\`
`;

const PLUGINS_SNIPPET = `import { Markdown, type MarkdownPlugin } from "@orz/ui-markdown";

const decorate: MarkdownPlugin = {
  name: "decorate",
  components: {
    // Wrap any element; Next draws it as the plugins after this one would.
    h2: ({ Next, ...props }) => (
      <div className="border-s-4 border-primary ps-3">
        <Next {...props} />
      </div>
    ),
  },
  // Wrap every code block; the innermost Next is the content registry.
  fence: ({ Next, ...props }) => (
    <div>
      <div className="text-ui-sm">{props.lang ?? "plain text"}</div>
      <Next {...props} />
    </div>
  ),
};

// A module constant: a fresh array makes <Markdown> reparse.
const plugins = [decorate];

<Markdown plugins={plugins}>{source}</Markdown>`;

const SOURCE_LINES_SNIPPET = `import { Markdown, type MarkdownPlugin } from "@orz/ui-markdown";
import { rehypeSourceLines, SOURCE_LINE_ATTR } from "@orz/ui-markdown/lib/rehype-source-lines";

const sourceLines: MarkdownPlugin = {
  name: "source-lines",
  // Stamps every block element with data-loc="start-end", 1-based and inclusive.
  rehypePlugins: [rehypeSourceLines],
  components: {
    p: ({ Next, ...props }) => (
      <div>
        <span>{props[SOURCE_LINE_ATTR]}</span>
        <Next {...props} />
      </div>
    ),
  },
  // FenceProps.loc is the parsed stamp: non-null only with rehypeSourceLines.
  fence: ({ Next, ...props }) => (
    <div>
      <span>{props.loc && \`\${props.loc.start}-\${props.loc.end}\`}</span>
      <Next {...props} />
    </div>
  ),
};

const plugins = [sourceLines];

<Markdown plugins={plugins}>{source}</Markdown>`;

const EMBEDS_SNIPPET = `import { codeContent } from "@orz/ui-code";
import { type ContentSource, ContentRenderers } from "@orz/ui-content";
import { AttachmentViewerProvider, attachmentCard, imageContent } from "@orz/ui-content/attachment";
import { attachmentLinks, Markdown, markdownContent, markdownEmbeds } from "@orz/ui-markdown";

// One resolver for both plugins: an address in the document, to the file it names or null.
const resolve = (href: string): ContentSource | null => files.get(href) ?? null;

const plugins = [markdownEmbeds({ resolve }), attachmentLinks({ resolve })];
const renderers = [attachmentCard(), imageContent(), markdownContent(), codeContent];

<ContentRenderers renderers={renderers}>
  <AttachmentViewerProvider>
    <Markdown plugins={plugins}>{source}</Markdown>
  </AttachmentViewerProvider>
</ContentRenderers>`;

const PAIRS_SNIPPET = `import { AttachmentViewerProvider } from "@orz/ui-content/attachment";
import { imagePairs, Markdown, markdownEmbeds } from "@orz/ui-markdown";

// One resolver for every plugin; the embeds plugin leaves a pair to imagePairs, and draws both
// files itself when \`resolve\` says one of them is no image.
const plugins = [imagePairs({ resolve }), markdownEmbeds({ resolve })];

// "![v1](a.png) → ![v2](b.png)", a paragraph of its own, is one comparison.
<AttachmentViewerProvider>
  <Markdown plugins={plugins}>{source}</Markdown>
</AttachmentViewerProvider>`;

const LINKS_SNIPPET = `import { AttachmentLinkDownload } from "@orz/ui-content/attachment";
import { attachmentLinks, Markdown } from "@orz/ui-markdown";

// A link that resolves to a file becomes an AttachmentLink chip; boxed draws a border, and action
// stands at its end. Any other link is left to the plugins after this one.
const plugins = [
  attachmentLinks({
    resolve,
    boxed: false,
    action: (file) => <AttachmentLinkDownload file={file} />,
  }),
];

<Markdown plugins={plugins}>{source}</Markdown>`;

const LOOKUP_SNIPPET = `import { type ContentSource, ContentRenderers } from "@orz/ui-content";
import { AttachmentViewerProvider } from "@orz/ui-content/attachment";
import { attachmentLinks, type FileResolver, imagePairs, Markdown, markdownEmbeds } from "@orz/ui-markdown";

const files: FileResolver = {
  // What the address alone says, synchronously: the paragraph is laid out by it.
  resolve: (href) => sourceOfAddress(href),
  // What the app knows now, read from its query cache: undefined while it looks,
  // null when there is no such file, else the file, deleted or not.
  useSource(href, source) {
    const query = useFileQuery(href);
    if (query.isPending) return undefined;
    if (query.isError) return source; // draw it as the address says
    return query.data;
  },
};

const plugins = [imagePairs(files), markdownEmbeds(files), attachmentLinks(files)];

<ContentRenderers renderers={renderers}>
  <AttachmentViewerProvider>
    <Markdown plugins={plugins}>{source}</Markdown>
  </AttachmentViewerProvider>
</ContentRenderers>`;

const DIMENSIONS_SNIPPET = `import { type FileResolver, imagePairs, Markdown, markdownEmbeds } from "@orz/ui-markdown";

const files: FileResolver = {
  // Said with the address, the size holds the picture's place while the lookup runs too.
  resolve: (href) => ({
    kind: "file",
    name: nameOf(href),
    url: href,
    dimensions: { width: 720, height: 460 },
  }),
  // Said by the lookup alone, it holds the place from the answer on, while the picture loads.
  useSource: (href, source) => useFile(href),
};

const plugins = [imagePairs(files), markdownEmbeds(files)];

<Markdown plugins={plugins}>{source}</Markdown>`;

const EXTERNAL_SNIPPET = `import { attachmentLinks, externalLinks, Markdown } from "@orz/ui-markdown";

// Last, so attachment links are claimed first. Leave it out to keep every link in this tab.
const plugins = [attachmentLinks({ resolve }), externalLinks()];

<Markdown plugins={plugins}>{source}</Markdown>`;

const CONTEXT_SNIPPET = `import { type MarkdownPlugin, MarkdownPluginsContext } from "@orz/ui-markdown";
import { useContext } from "react";

// A document embedded in the one this is passed to is drawn without it.
const sourceLines: MarkdownPlugin = { name: "source-lines", inherited: false, … };

// What a document embedded in the enclosing <Markdown> is drawn with; undefined outside one.
const plugins = useContext(MarkdownPluginsContext);`;

const code = (snippet: string) => ({
  docs: { source: { code: snippet, language: "tsx" } },
});

/**
 * GitHub-style markdown. Fences and embeds are drawn through `@orz/ui-content`'s registry, so the
 * stories that show highlighted code register `@orz/ui-code`'s `codeContent` around it.
 */
const meta = {
  title: "ui-markdown/Markdown",
  component: Markdown,
  args: { children: GFM },
  argTypes: { plugins: { control: false } },
  decorators: [withWidth("max-w-3xl")],
  parameters: { guidelines: "/guidelines/patterns/code-blocks/" },
} satisfies Meta<typeof Markdown>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {
  decorators: [CODE],
};

export const FrontmatterYaml: Story = { args: { children: FRONTMATTER_YAML } };

export const FrontmatterToml: Story = { args: { children: FRONTMATTER_TOML } };

export const Folds: Story = {
  args: { children: DETAILS },
  decorators: [CODE],
};

/**
 * Every fence sits in `@orz/ui-code`'s `FenceFrame`: Copy, its language, a filename the info
 * string names (`yaml compose.yaml`, `title="…"`) with Download, and a cut on a long one.
 */
export const Fences: Story = {
  args: { children: FENCES_DOC },
  decorators: [CODE],
};

/** `collapseLongFences={false}` keeps every line of a long fence on the page, for a review. */
export const CollapseLongFences: Story = {
  args: { children: FENCES_DOC, collapseLongFences: false },
  decorators: [CODE],
};

/**
 * `headingLevel` is the level a `#` is drawn at; the rest follow it down. A document embedded in
 * this one starts a level further down still, so the guide's `#` is an `h3`.
 */
export const HeadingLevel: Story = {
  args: { children: HEADING_DOC, headingLevel: 2 },
  render: (args) => <Markdown {...args} plugins={EMBED_PLUGINS} />,
  decorators: ATTACHMENTS,
  parameters: code(HEADING_SNIPPET),
};

/**
 * `breaks` draws each newline its author typed as a line break, as GitHub draws a comment. None
 * is left under a block embed, which ends its own line, and a pair still pairs across lines. The
 * embedded file keeps its own newlines spaces.
 */
export const Breaks: Story = {
  args: { children: BREAKS_DOC, breaks: true },
  render: (args) => <Markdown {...args} plugins={PAIR_PLUGINS} />,
  decorators: ATTACHMENTS,
  parameters: code(BREAKS_SNIPPET),
};

/** Raw HTML and refused links are shown as what was typed. */
export const RawHtmlAndRefusedLinks: Story = { args: { children: UNSAFE } };

/** With no code renderer registered, every fence is the registry's plain `<pre><code>`. */
export const WithoutRenderers: Story = {};

/** A plugin that wraps `h2` through `components` and every code block through `fence`. */
export const Plugins: Story = {
  args: { children: PLUGIN_DEMO },
  render: (args) => <Markdown {...args} plugins={DECORATED} />,
  decorators: [CODE],
  parameters: code(PLUGINS_SNIPPET),
};

/**
 * `rehypeSourceLines` stamps each block with the source lines it came from; a fence wrapper gets
 * them parsed, as `loc`. What selection anchoring maps a reader's selection back through.
 */
export const RehypeSourceLines: Story = {
  args: { children: PLUGIN_DEMO },
  render: (args) => <Markdown {...args} plugins={SOURCE_LINES_LIST} />,
  decorators: [CODE],
  parameters: code(SOURCE_LINES_SNIPPET),
};

/**
 * A document embedding an image, a source file and another markdown document, which embeds one
 * in turn. The second level is past the depth limit, so it is a link chip.
 */
export const MarkdownEmbeds: Story = {
  args: { children: guideText },
  render: (args) => <Markdown {...args} plugins={EMBED_PLUGINS} />,
  decorators: ATTACHMENTS,
  parameters: code(EMBEDS_SNIPPET),
};

/**
 * A paragraph that is two images and an arrow, `![v1](a.png) → ![v2](b.png)`, is one comparison,
 * its sides tagged by the alts. A click on either picture opens it in the viewer, paging through
 * every comparison below the provider. Two files that are not both pictures are drawn each as
 * itself, the arrow between them.
 */
export const ImagePairs: Story = {
  args: { children: PAIRS_DOC },
  render: (args) => <Markdown {...args} plugins={PAIR_PLUGINS} />,
  decorators: ATTACHMENTS,
  parameters: code(PAIRS_SNIPPET),
};

/**
 * Links to files become attachment chips that open the viewer, each with its download at the end;
 * other links stay links.
 */
export const AttachmentLinks: Story = {
  args: { children: LINKS_DOC },
  render: (args) => <Markdown {...args} plugins={LINK_PLUGINS} />,
  decorators: ATTACHMENTS,
  parameters: code(LINKS_SNIPPET),
};

/**
 * Files the app looks up before it knows them, through `useSource`. For the first 1.2 s every
 * lookup is still running: the links are chips already, and the image, the card's lines and the
 * comparison's sides fade in placeholders only after half a second. Then the found files draw,
 * the missing plan and notes say "not found", and the deleted logo says "deleted".
 */
export const FileLookup: Story = {
  args: { children: LOOKUP_DOC },
  render: (args) => <Markdown {...args} plugins={LOOKUP_PLUGINS} />,
  decorators: ATTACHMENTS,
  parameters: code(LOOKUP_SNIPPET),
};

/**
 * Pictures whose `dimensions` `resolve` gives with the address: their places are held from the
 * first frame, while the lookup runs and while they load, and the text under them stays where it
 * is. The comparison takes any mode meanwhile.
 */
export const Dimensions: Story = {
  args: { children: DIMENSIONS_DOC },
  render: (args) => <Markdown {...args} plugins={DIMENSIONS_PLUGINS} />,
  decorators: ATTACHMENTS,
  parameters: code(DIMENSIONS_SNIPPET),
};

/** Links to another origin open in a new tab, marked ↗; file, same-page and mail links do not. */
export const ExternalLinks: Story = {
  args: { children: EXTERNAL_DOC },
  render: (args) => <Markdown {...args} plugins={EXTERNAL_PLUGINS} />,
  decorators: ATTACHMENTS,
  parameters: code(EXTERNAL_SNIPPET),
};

/**
 * The plugins of the enclosing `<Markdown>` that a document embedded in it inherits, for a
 * renderer drawn inside it. `markdownContent` reads it, so an embedded document is drawn with its
 * host's plugins: both headings are banded. The source-line gutter is marked `inherited: false`,
 * so the embedded document has none.
 */
export const MarkdownPluginsContext: Story = {
  args: { children: CONTEXT_DOC },
  render: (args) => <Markdown {...args} plugins={CONTEXT_PLUGINS} />,
  decorators: [CONTEXT_RENDERERS],
  parameters: code(CONTEXT_SNIPPET),
};

/**
 * In-memory `.md` files embedding each other. The first embedded document renders; the one it
 * embeds is past the depth limit and becomes a link, which is what stops the cycle.
 */
export const EmbedCycle: Story = {
  args: { children: EMBED_DEMO },
  render: (args) => <Markdown {...args} plugins={CYCLE_PLUGINS} />,
  decorators: [EMBED_RENDERERS],
  tags: ["edge", "!autodocs"],
};

/**
 * An arrow between two files of every kind: only two pictures are a comparison. A file whose
 * address says nothing of its kind is taken for a picture while it is looked up, and its side is a
 * link to it once it turns out to be none.
 */
export const ImagePairKinds: Story = {
  args: { children: KINDS_DOC },
  render: (args) => <Markdown {...args} plugins={KIND_PLUGINS} />,
  decorators: ATTACHMENTS,
  tags: ["edge", "!autodocs"],
};

/**
 * An embedded image inside a link is a plain image, and a click on it goes where the link does.
 * Alone, it is a link to the file whose plain click opens the viewer.
 */
export const LinkedImage: Story = {
  args: {
    children:
      "[![logo](files/logo.svg)](https://example.com/) ![logo](files/logo.svg)",
  },
  render: (args) => <Markdown {...args} plugins={EMBED_PLUGINS} />,
  decorators: ATTACHMENTS,
  tags: ["edge", "!autodocs"],
};

const TASKS_DOC = `Before the release:

- [x] Write the notes
- [ ] Book the room
  - [x] Ask the [team](https://example.com/team)
  - [ ] Pay the \`deposit\`
- [ ] Send them

And after it, a line apart:

- [ ] Thank everyone

  By name.

- [ ] ![The board as it was](files/settings-before.svg)
`;

/** A plugin of the app's that lets a reader tick a task's box. */
const ticks: MarkdownPlugin = {
  name: "ticks",
  components: {
    input: function Tick({ Next, node: _node, ...props }) {
      const [on, setOn] = useState(props.checked === true);
      return (
        <Next
          {...props}
          disabled={false}
          checked={on}
          onChange={() => setOn(!on)}
        />
      );
    },
  },
};
const TICKS = [ticks, ...EMBED_PLUGINS];

/**
 * A task's box is named by its own line, once: not by the tasks under it, nor by a second paragraph.
 * Below, a plugin draws boxes that can be ticked, by their words too.
 */
export const Tasks: Story = {
  args: { children: TASKS_DOC },
  render: (args) => (
    <div className="grid gap-8">
      <Markdown {...args} plugins={EMBED_PLUGINS} />
      <Markdown {...args} plugins={TICKS} />
    </div>
  ),
  decorators: [EMBED_RENDERERS, withWidth("max-w-xl")],
  tags: ["edge", "!autodocs"],
  play: async ({ canvas, userEvent }) => {
    const names = [
      "Write the notes",
      "Book the room",
      "Ask the team",
      "Pay the deposit",
      "Send them",
      "Thank everyone",
      "The board as it was",
    ];
    for (const name of names)
      await expect(canvas.getAllByRole("checkbox", { name })).toHaveLength(2);
    const [still, live] = canvas.getAllByRole("checkbox", {
      name: "Send them",
    });
    for (const words of canvas.getAllByText("Send them"))
      await userEvent.click(words);
    await expect(still).not.toBeChecked();
    await expect(live).toBeChecked();
  },
};

const MIXED_LISTS_DOC = `- An ordinary item, whose words run on for long enough to go over to a second line where the column is a narrow one
- [ ] A task to tick
- [x] One done
  - [ ] A task under it
  - An ordinary item beside that one
    - Deeper
    - [ ] And a task there
- Last

1. A numbered item
2. [ ] A task to tick
3. Another numbered one
   - Under it

> - An ordinary item
> - [ ] A task
`;

const MIXED_LISTS_ARABIC_DOC = `- عنصر عادي كلماته طويلة بما يكفي لتنتقل إلى سطر ثان حيث يكون العمود ضيقا
- [ ] مهمة لم تنجز
- [x] مهمة منجزة
  - [ ] مهمة تحتها
  - عنصر عادي بجانبها

1. عنصر مرقم
2. [ ] مهمة لم تنجز
`;

/**
 * Tasks and ordinary items in one list: a bullet stands over the middle of the boxes, a number in
 * their room, and the words of all are in one line, in a page read from the right as well.
 */
export const MixedLists: Story = {
  args: { children: MIXED_LISTS_DOC },
  render: (args) => (
    <div className="grid grid-cols-2 gap-8">
      <Markdown {...args} />
      <div dir="rtl">
        <Markdown {...args}>{MIXED_LISTS_ARABIC_DOC}</Markdown>
      </div>
    </div>
  ),
  tags: ["edge", "!autodocs"],
};

const RIGHT_TO_LEFT_DOC = `---
title: ملاحظات الإصدار
tags: [release, notes]
---

## ملاحظات الإصدار

النص يبدأ من اليمين، ومعه [رابط إلى موقع آخر](https://example.com/spec) ورمز \`pnpm test\`.[^one]

> اقتباس: يقف الخط عند بداية السطر.
>
> - [x] مهمة منجزة

- [ ] مهمة فيها صورة ![شعار](files/logo.svg)
- [x] مهمة منجزة
- عنصر عادي

| الإعداد | القيمة |
| --- | --- |
| المحاولات | 3 |
| المهلة | 30 |
| اللون | نعم |

<details>
<summary>قسم مغلق</summary>

داخل القسم.

</details>

<details open>
<summary>قسم مفتوح</summary>

داخل القسم المفتوح.

</details>

[^one]: حاشية في آخر الصفحة.
`;

/**
 * A document in Arabic: a quote's bar, a table's round corners, a fold's arrow and the mark of a link
 * out of the site stand where the text begins or point the way it runs. The file's own source, its
 * frontmatter and its code, reads from the left.
 */
export const RightToLeft: Story = {
  args: { children: RIGHT_TO_LEFT_DOC },
  render: (args) => (
    <div dir="rtl">
      <Markdown {...args} plugins={[externalLinks(), ...EMBED_PLUGINS]} />
    </div>
  ),
  decorators: [EMBED_RENDERERS, withWidth("max-w-xl")],
  tags: ["edge", "!autodocs"],
};

const EITHER_WAY_DOC = `## Release notes

The fetch task now retries once before it gives up. See [the report](https://example.com/spec), and \`pnpm test\`.

مهمة الجلب تعيد المحاولة مرة واحدة قبل أن تتوقف. راجع [التقرير](https://example.com/spec) و\`pnpm test\`.

\`fetch-task.ts\` هو الملف الذي تغيّر.

> A quote, with its bar at its own start.

> اقتباس، وخطه عند بدايته.

- An item
- [x] A task

1. عنصر
2. [x] مهمة

| Setting | Default |
| --- | --- |
| retries | 3 |

| الإعداد | القيمة |
| --- | --- |
| المحاولات | 3 |

<details>
<summary>A fold</summary>

Inside it.

</details>

<details>
<summary>قسم مغلق</summary>

داخله.

</details>
`;

/**
 * English and Arabic in one document, on a page read from the left and in a part read from the right:
 * each block starts at its own side, its bullets, its bar, its box and its arrow with it, and the two
 * documents are drawn the same.
 */
export const EitherWay: Story = {
  args: { children: EITHER_WAY_DOC },
  render: (args) => (
    <div className="grid grid-cols-2 gap-8">
      <Markdown {...args} plugins={EXTERNAL_PLUGINS} />
      <div dir="rtl">
        <Markdown {...args} plugins={EXTERNAL_PLUGINS} />
      </div>
    </div>
  ),
  tags: ["edge", "!autodocs"],
};

/**
 * Each thing markdown can write, once, with no renderer for its code: what the computed-style
 * probe reads before and after the typography moves.
 */
export const Matrix: Story = {
  args: { children: MATRIX_DOC },
  render: (args) => <Markdown {...args} plugins={MATRIX_PLUGINS} />,
  decorators: [withRenderers(nameOnly), withWidth("max-w-xl")],
  tags: ["edge", "!autodocs"],
};

/**
 * Each component that can stand in a document, put there by a plugin, for the same probe.
 */
export const MatrixComponents: Story = {
  args: { children: MATRIX_COMPONENTS_DOC },
  render: (args) => <Markdown {...args} plugins={PIECES_PLUGINS} />,
  decorators: [withWidth("max-w-xl")],
  tags: ["edge", "!autodocs"],
};
