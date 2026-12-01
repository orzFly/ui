import type { ReactNode } from "react";

/**
 * The home page's one column, centred and capped at the widest screen: the cover, the window and
 * the sheet, a module gap apart and from the window's edge from md up.
 */
export function HomePage({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-screen-2xl flex-col gap-module md:p-module">
      {children}
    </div>
  );
}
