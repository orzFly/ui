import { NOTES } from "@orz/fixtures/notes.ts";
import { clsx } from "clsx";
import { ChevronRightIcon } from "lucide-react";
import { useState } from "react";

const TITLES = NOTES.filter((note) => note.folder === "Projects").map(
  (note) => /^# (.*)$/m.exec(note.body)?.[1] ?? note.id,
);

export function TurningChevron() {
  const [open, setOpen] = useState(false);
  return (
    <div className="grid gap-1 text-ui">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex items-center gap-1.5 rounded-item px-2 py-1 font-medium transition-colors hover:bg-highlight"
      >
        <ChevronRightIcon
          aria-hidden
          className={clsx(
            "size-4 text-muted-foreground motion-safe:transition-transform motion-safe:duration-150",
            open && "rotate-90",
          )}
        />
        Projects
      </button>
      {open && (
        <ul className="grid gap-1 pl-8">
          {TITLES.map((title) => (
            <li key={title}>{title}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
