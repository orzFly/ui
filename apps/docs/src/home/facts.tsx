import { clsx } from "clsx";
import type { ReactNode } from "react";
import { mdxComponents } from "../mdx.tsx";

/**
 * The page's facts under the tour, on the same sheet: its sections one under another, and from lg
 * two side by side under the wide ones.
 */
export function HomeFacts({ children }: { children: ReactNode }) {
  return (
    <div className="grid gap-x-16 gap-y-10 px-5 py-10 md:px-10 lg:grid-cols-2 xl:px-8 print:flex print:flex-col">
      {children}
    </div>
  );
}

const Heading = mdxComponents.h2;

/** `By AI, for AI` is `by-ai-for-ai`. */
const slug = (title: string) =>
  title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** One section of the facts under its heading, as a reading page draws an h2; `wide` spans both columns. */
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
      className={clsx("min-w-0", wide && "lg:col-span-2")}
    >
      <Heading id={id}>{title}</Heading>
      {children}
    </section>
  );
}
