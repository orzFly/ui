import { clsx } from "clsx";
import { CheckIcon, type LucideIcon, XIcon } from "lucide-react";
import type { ReactNode } from "react";

/** A Do and a Don't side by side, stacked on a phone. */
export function DoDont({ children }: { children: ReactNode }) {
  return <div className="my-6 grid gap-4 md:grid-cols-2">{children}</div>;
}

/**
 * The verdict is a labelled marker, and its colour stays on the label, so a
 * page of pairs does not read as a page of alarms. The stage is a picture of
 * the rule made of a control's words, which would read as the page's own text
 * in a search excerpt or the Markdown copy, so both take the caption alone.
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
  tone: string;
  show?: ReactNode;
  ground?: boolean;
  children: ReactNode;
}) {
  return (
    <figure className="m-0 flex flex-col overflow-hidden rounded-surface border">
      {show !== undefined && (
        <div
          data-pagefind-ignore
          className={clsx(
            "grid flex-1 content-center gap-3 p-5",
            ground && "bg-ground [--orz-background:var(--orz-ground)]",
          )}
        >
          {show}
        </div>
      )}
      <figcaption
        className={clsx(
          "px-4 py-3 text-prose-sm leading-prose-sm [&>p]:my-0",
          show === undefined ? "flex-1" : "border-t",
        )}
      >
        <b
          className={clsx("mb-1 flex items-center gap-1.5 font-semibold", tone)}
        >
          <span
            aria-hidden
            className="inline-grid size-4 shrink-0 place-items-center border border-current"
          >
            <Icon className="size-3 stroke-3" />
          </span>
          {label}
        </b>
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
  return (
    <Verdict label="Do" Icon={CheckIcon} tone="text-success-ink" {...props} />
  );
}

/** What not to do, and why; `show` and `ground` as on `Do`. */
export function Dont(props: {
  show?: ReactNode;
  ground?: boolean;
  children: ReactNode;
}) {
  return (
    <Verdict
      label="Don't"
      Icon={XIcon}
      tone="text-destructive-ink"
      {...props}
    />
  );
}
