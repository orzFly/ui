import type { ReactNode } from "react";

/**
 * The home page's one column, centred and capped at the widest screen: the cover, the window and
 * the facts, all on the one sheet of paper under the site header.
 */
export function HomePage({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-screen-2xl flex-col">{children}</div>
  );
}
