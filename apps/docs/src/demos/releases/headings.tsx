import { type ComponentProps, createContext, useContext } from "react";

/**
 * The level the console's own headings start at: 2 on its page, under the page's h1; 3 inside
 * another page's section, whose heading is the h2 above it.
 */
export const HeadingLevel = createContext(2);

export const useHeadingLevel = () => useContext(HeadingLevel);

type Level = 1 | 2 | 3 | 4 | 5 | 6;

/** A heading `offset` levels below the console's first, so the outline holds wherever it is drawn. */
export function Heading({
  offset = 0,
  ...props
}: ComponentProps<"h2"> & { offset?: number }) {
  const level = Math.min(6, useHeadingLevel() + offset) as Level;
  const Tag = `h${level}` as const;
  return <Tag {...props} />;
}
