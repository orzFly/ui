import { NOTES, type Note } from "@orz/fixtures/notes.ts";
import { Button } from "@orz/ui/components/button";
import { Frame } from "@orz/ui/components/frame";
import { Pane } from "@orz/ui/components/pane";
import { DelayedSkeleton, Skeleton } from "@orz/ui/components/skeleton";
import { useEffect, useRef, useState } from "react";

const titleOf = (note: Note) => /^# (.+)$/m.exec(note.body)?.[1] ?? "Untitled";
const openingOf = (note: Note) =>
  note.body.split("\n\n")[1]?.replace(/\s#[\w-]+/g, "") ?? "";

const OPENS = [
  { id: "retry-design", takes: 200 },
  { id: "job-states", takes: 2000 },
].flatMap(({ id, takes }) => {
  const note = NOTES.find((each) => each.id === id);
  return note ? [{ note, takes }] : [];
});

export function OpeningNotes() {
  const [shown, setShown] = useState(OPENS[0]?.note);
  const [loading, setLoading] = useState(false);
  // Stands in for the request: the note arrives `takes` ms after it was asked for.
  const request = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(request.current), []);

  const open = (note: Note, takes: number) => {
    window.clearTimeout(request.current);
    setLoading(true);
    request.current = window.setTimeout(() => {
      setLoading(false);
      setShown(note);
    }, takes);
  };

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2">
        {OPENS.map(({ note, takes }) => (
          <Button
            key={note.id}
            variant="outline"
            onClick={() => open(note, takes)}
          >
            {titleOf(note)}, in {takes / 1000} s
          </Button>
        ))}
      </div>
      <Frame asChild>
        <Pane
          purpose="document"
          asChild
          className="grid min-h-32 content-start gap-2 p-4"
        >
          <article aria-busy={loading}>
            {loading ? (
              <DelayedSkeleton className="grid gap-2">
                <Skeleton className="h-7 w-40" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-5/6" />
              </DelayedSkeleton>
            ) : (
              shown && (
                <>
                  <h3 className="font-semibold text-heading-3">
                    {titleOf(shown)}
                  </h3>
                  <p className="text-ui">{openingOf(shown)}</p>
                </>
              )
            )}
          </article>
        </Pane>
      </Frame>
    </div>
  );
}
