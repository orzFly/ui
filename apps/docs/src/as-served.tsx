import { createContext, type ReactElement, useContext } from "react";

/**
 * Turns an element into HTML apart from the page's own render; null in a browser. entry-server.tsx
 * gives it, so no browser fetches React's server renderer for it.
 */
export const StaticMarkup = createContext<
  ((element: ReactElement) => string) | null
>(null);

/**
 * What the server drew of `children`, standing until something takes its place: hydration leaves
 * the HTML it finds here alone. For a part that a browser draws from what the server cannot know
 * (the reader's theme), and so not alike: drawn by React on both sides, it would fail to hydrate,
 * and left out, the page would move when it came.
 */
export function AsServed({ children }: { children: ReactElement }) {
  const markup = useContext(StaticMarkup);
  return (
    <div
      suppressHydrationWarning
      // biome-ignore lint/security/noDangerouslySetInnerHtml: the server's own render of the element, and nothing in a browser
      dangerouslySetInnerHTML={{ __html: markup?.(children) ?? "" }}
    />
  );
}
