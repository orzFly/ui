import { Badge } from "@orz/ui/components/badge";
import { Frame } from "@orz/ui/components/frame";
import { clsx } from "clsx";
import { CheckIcon, type LucideIcon, XIcon } from "lucide-react";
import type { ReactNode } from "react";

/** A Do and a Don't side by side, their stages one height and their words on one line, stacked on a phone. */
export function DoDont({ children }: { children: ReactNode }) {
  return (
    <div className="my-6 grid gap-x-6 gap-y-6 md:grid-cols-2 md:grid-rows-[auto_auto] md:gap-y-0">
      {children}
    </div>
  );
}

/**
 * The verdict's colour stays on its badge, so a page of pairs does not read as
 * a page of alarms. The stage is a picture of the rule made of a control's
 * words, which would read as the page's own text in a search excerpt or the
 * Markdown copy, so both take the caption alone.
 */
function Verdict({
  label,
  Icon,
  tone,
  show,
  ground = false,
  children,
}: {
  label: string;
  Icon: LucideIcon;
  tone: "success" | "destructive";
  show?: ReactNode;
  ground?: boolean;
  children: ReactNode;
}) {
  return (
    <figure className="m-0 flex flex-col md:row-span-2 md:grid md:grid-rows-subgrid">
      {show !== undefined && (
        <Frame
          data-pagefind-ignore
          className={clsx(
            "mb-3 grid content-center gap-3 p-5",
            ground && "bg-ground [--orz-background:var(--orz-ground)]",
          )}
        >
          {show}
        </Frame>
      )}
      <figcaption className="text-prose-sm leading-prose-sm [&>p]:my-0">
        {/* A <b>, so the Markdown copy sets the verdict apart from the rule after it. */}
        <Badge asChild variant={tone} className="mb-1.5">
          <b>
            <Icon data-icon="inline-start" />
            {label}
          </b>
        </Badge>
        {children}
      </figcaption>
    </figure>
  );
}

/**
 * What to do. `show` is a live stage above the caption; without it the
 * caption stands alone, for a rule that is words only. `ground` lays the stage
 * on the page's ground, for modules that stand on it.
 */
export function Do(props: {
  show?: ReactNode;
  ground?: boolean;
  children: ReactNode;
}) {
  return <Verdict label="Do" Icon={CheckIcon} tone="success" {...props} />;
}

/** What not to do, and why; `show` and `ground` as on `Do`. */
export function Dont(props: {
  show?: ReactNode;
  ground?: boolean;
  children: ReactNode;
}) {
  return <Verdict label="Don't" Icon={XIcon} tone="destructive" {...props} />;
}
