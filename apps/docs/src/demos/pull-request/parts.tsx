import { isAgent } from "@orz/fixtures/agents.ts";
import { Avatar, AvatarFallback } from "@orz/ui/components/avatar";
import { Skeleton } from "@orz/ui/components/skeleton";
import { isPlainClick } from "@orz/ui/lib/link";
import { CircleCheckIcon, CircleXIcon } from "lucide-react";
import type { CSSProperties, MouseEvent, ReactNode } from "react";
import { ClientOnly } from "../../hydrated.tsx";
import type { CiJob } from "./run.ts";

/** A page of the pull request: each is a place of its own, as on a code host. */
export type PullRequestPage = "conversation" | "commits" | "checks" | "files";

/** `#pulls` is the pull request's conversation, `#pulls/<page>` each of its other pages. */
export const pageHref = (page: PullRequestPage) =>
  page === "conversation" ? "#pulls" : `#pulls/${page}`;

/** A job's log on the Checks page. */
export const jobHref = (id: string) => `${pageHref("checks")}/${id}`;

/** A commit's patch on the Commits page. */
export const commitHref = (hash: string) => `${pageHref("commits")}/${hash}`;

/**
 * A link's click that `open` takes over: a plain one, which it handles in place; any other
 * click opens the link where the reader asked.
 */
export const inPlace = (open: () => void) => (event: MouseEvent) => {
  if (!isPlainClick(event)) return;
  event.preventDefault();
  open();
};

export function UserAvatar({
  login,
  size = "sm",
}: {
  login: string;
  size?: "sm" | "default";
}) {
  return (
    <Avatar
      size={size}
      shape={isAgent(login) ? "hexagon" : "circle"}
      aria-hidden
    >
      <AvatarFallback>{login.slice(0, 1).toUpperCase()}</AvatarFallback>
    </Avatar>
  );
}

export function StatusIcon({ status }: { status: CiJob["status"] }) {
  return status === "failed" ? (
    <CircleXIcon
      aria-label="failed"
      className="size-4 shrink-0 text-destructive-ink"
    />
  ) : (
    <CircleCheckIcon
      aria-label="passed"
      className="size-4 shrink-0 text-success-ink"
    />
  );
}

// What a pane in "viewer" placement fills: a log, a patch.
export const PANE: CSSProperties & Record<`--${string}`, string> = {
  "--orz-attachment-pane-height": "min(40rem, 75dvh)",
};

/** A pane drawn in the browser only: the renderers measure and fetch, which a prerender cannot. */
export function Pane({
  children,
  height = "h-(--orz-attachment-pane-height)",
}: {
  children: () => ReactNode;
  /** The fallback's height, as a class. */
  height?: string;
}) {
  return (
    <ClientOnly fallback={<Skeleton className={`${height} w-full`} />}>
      {children()}
    </ClientOnly>
  );
}
