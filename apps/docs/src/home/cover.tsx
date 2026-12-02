import type { ReactNode } from "react";
import { Command, installOf, LinkButton } from "../mdx.tsx";

/**
 * What the library is, how to install it and where to start, standing on the page's ground rather
 * than in a card: the page's heading, `children` as its lede, the install line and the two ways in.
 * From xl it heads the tour's narrow column, so the heading steps down to the display size.
 */
export function HomeCover({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <h1 className="max-w-[20ch] text-balance font-semibold text-display tracking-tight md:text-display-wide xl:text-display">
        {title}
      </h1>
      <p className="mt-4 max-w-[60ch] text-pretty text-muted-foreground text-prose-lg leading-prose">
        {children}
      </p>
      <div className="mt-5 max-w-full font-mono" data-pagefind-ignore>
        <Command command={installOf("@orz/ui").command} />
      </div>
      <div className="mt-5 flex flex-wrap gap-2" data-pagefind-ignore>
        <LinkButton to="/start/">Get started</LinkButton>
        <LinkButton to="/demos/gallery/" variant="outline">
          Open the gallery
        </LinkButton>
      </div>
    </div>
  );
}
