import type { Element } from "hast";
import type { ComponentProps, ComponentType, JSX } from "react";
import type { PluggableList } from "unified";

/** What react-markdown hands an element override: the element's props, plus its hast node. */
export type ElementProps<Tag extends keyof JSX.IntrinsicElements> =
  ComponentProps<Tag> & { node?: Element };

/** Tags a plugin may wrap. `<pre>` is `<Markdown>`'s own: it reads fences out of it. */
export type WrappableTag = Exclude<keyof JSX.IntrinsicElements, "pre">;

export type FenceProps = {
  /** The contents, without the trailing newline every fence carries. */
  code: string;
  /** The info string's first word as written; undefined for an indented block. */
  lang: string | undefined;
  /**
   * The info string after its first word, as written (`compose.yaml`, `title="x.ts" {1,3}`);
   * undefined when there is none. `fenceTitle` reads a filename out of it.
   */
  meta?: string;
  /** 1-based inclusive source lines of the whole block, markers included; null when unstamped. */
  loc: { start: number; end: number } | null;
};

export type ElementWrapper<Tag extends WrappableTag> = ComponentType<
  ElementProps<Tag> & { Next: ComponentType<ElementProps<Tag>> }
>;

export type MarkdownPlugin = {
  name: string;
  /**
   * Whether a document embedded in the one the plugin is passed to, such as a file
   * `markdownContent` draws, is drawn with it too (default true). False for what belongs to the
   * host document alone, such as marks over its own source lines.
   */
  inherited?: boolean;
  /** Appended, in list order, after the fixed syntax chain. */
  remarkPlugins?: PluggableList;
  /**
   * Appended, in list order, after `rehypeDetails` and `rehypeHeadingLevels`. A task's words are still
   * straight in its item here; `rehypeTaskLabels` comes next.
   */
  rehypePlugins?: PluggableList;
  /**
   * Appended, in list order, after every plugin's `rehypePlugins`. A pass that marks where an
   * element is drawn belongs here: run any earlier, a plugin's pass listed after it may still
   * add the element, or move it.
   */
  finalRehypePlugins?: PluggableList;
  /**
   * Wrap any element. `Next` renders it the way the plugins after this one would. A heading is
   * keyed by the level it is drawn at (`headingLevel`), not by the `#`s it was written with.
   */
  components?: { [Tag in WrappableTag]?: ElementWrapper<Tag> };
  /** Wrap a parsed code block. The innermost `Next` is the registry. */
  fence?: ComponentType<FenceProps & { Next: ComponentType<FenceProps> }>;
};
