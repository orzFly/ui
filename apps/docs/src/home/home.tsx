import type { ReactNode } from "react";

/**
 * The home page's one column, centred and capped at the widest screen: the cover, the window and
 * the sheet, met on hairline seams, with no gap between them or round them.
 */
export function HomePage({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-screen-2xl flex-col gap-px">
      {children}
    </div>
  );
}
