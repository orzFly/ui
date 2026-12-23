import "#base/load-more.css";
import "#look/load-more.css";
import { type RefObject, useEffect, useRef } from "react";
import { cls, partClass, slotOf } from "../names/index.ts";
import { Button } from "./button.tsx";
import { LoadFailure } from "./load-failure.tsx";

export function LoadMoreFailure({
  error,
  onRetry,
  retrying,
  focusRequested,
  className,
}: {
  error: Error;
  onRetry: () => void;
  retrying: boolean;
  focusRequested: RefObject<boolean>;
  className?: string;
}) {
  const failure = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (retrying || !focusRequested.current) return;
    // Consume the click once even when the reader has moved elsewhere, so
    // later remounts cannot deliver stale focus.
    focusRequested.current = false;
    if (document.activeElement !== document.body) return;
    failure.current?.querySelector<HTMLButtonElement>("button")?.focus();
  });

  return (
    <div
      ref={failure}
      data-slot={slotOf("load-more-failure")}
      className={partClass("load-more-failure")}
    >
      <LoadFailure
        message="Couldn't load more."
        detail={error.message}
        onRetry={onRetry}
        retrying={retrying}
        className={className}
      />
    </div>
  );
}

export function LoadMoreFooter({
  pending,
  error,
  onLoadMore,
  focusRequested,
}: {
  pending: boolean;
  error: Error | null;
  onLoadMore: () => void;
  focusRequested: RefObject<boolean>;
}) {
  const loadMore = useRef<HTMLButtonElement>(null);
  const failed = useRef(false);
  useEffect(() => {
    // Until the load settles the click stays unspent: a failure hands it to
    // LoadMoreFailure, which takes the focus to Retry with it.
    if (error) {
      failed.current = true;
      return;
    }
    if (pending) return;
    const retried = failed.current;
    failed.current = false;
    if (!focusRequested.current) return;
    // Spent even when nothing moves: a caller that hides the footer with its
    // last page leaves the flag set for the next footer it mounts.
    focusRequested.current = false;
    // Only a retry that succeeded took the focus away, with the Retry that
    // held it. Load more keeps its own: the body holds the focus after a
    // click that never focused it (Safari), and focusing Load more from
    // there would scroll the list past the page it just added.
    if (!retried || document.activeElement !== document.body) return;
    loadMore.current?.focus();
  });

  if (error) {
    return (
      <LoadMoreFailure
        error={error}
        onRetry={onLoadMore}
        retrying={pending}
        focusRequested={focusRequested}
        className={cls("orz-load-more-footer-failure")}
      />
    );
  }

  return (
    <div data-slot={slotOf("load-more")} className={partClass("load-more")}>
      <Button ref={loadMore} variant="outline" size="sm" onClick={onLoadMore}>
        {pending ? "Loading…" : "Load more"}
      </Button>
    </div>
  );
}
