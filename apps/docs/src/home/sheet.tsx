import { Pane } from "@orz/ui/components/pane";
import { cn } from "@orz/ui/lib/utils";
import type { ReactNode } from "react";
import { mdxComponents } from "../mdx.tsx";

/**
 * The page's facts on one sheet, drawn as a reading page's: its sections one under another, and
 * from lg two side by side under the wide ones. The padding is a layer in, since a style may give
 * the sheet's own edge a padding of its own, as raymond's sunken well does.
 */
export function HomeSheet({ children }: { children: ReactNode }) {
  return (
    <Pane
      purpose="document"
      className="bg-card text-card-foreground [--background:var(--card)] md:rounded-surface md:border md:shadow-surface"
    >
      <div className="grid gap-x-16 gap-y-10 px-5 py-10 md:px-10 lg:grid-cols-2">
        {children}
      </div>
    </Pane>
  );
}

const Heading = mdxComponents.h2;

/** `By AI, for AI` is `by-ai-for-ai`. */
const slug = (title: string) =>
  title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** One section of the sheet under its heading, as a reading page draws an h2; `wide` spans both columns. */
export function HomeSection({
  title,
  wide = false,
  children,
}: {
  title: string;
  wide?: boolean;
  children: ReactNode;
}) {
  const id = slug(title);
  return (
    <section
      aria-labelledby={id}
      className={cn("min-w-0", wide && "lg:col-span-2")}
    >
      <Heading id={id}>{title}</Heading>
      {children}
    </section>
  );
}
