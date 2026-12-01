import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@orz/ui/components/dialog";
import { Kbd } from "@orz/ui/components/kbd";
import type { KeyboardEvent } from "react";
import { useShortcutsEnabled } from "../../shortcuts.ts";

/** The keys, as `KeyboardEvent.key` spells them, and what each does. `/` is the site's search. */
export const KEYS = {
  next: { key: "j", label: "Next release" },
  previous: { key: "k", label: "Previous release" },
  select: { key: "x", label: "Select the release" },
  open: { key: "Enter", label: "Show the release" },
  live: { key: "l", label: "Live updates on or off" },
  retry: { key: "r", label: "Retry the failed release" },
  settings: { key: ",", label: "Settings" },
  help: { key: "?", label: "Keyboard shortcuts" },
} as const;

export type KeyAction = keyof typeof KEYS;

const BY_KEY = new Map<string, KeyAction>(
  Object.entries(KEYS).map(([action, { key }]) => [key, action as KeyAction]),
);

/** How a key is printed: a letter as its key cap shows it. */
export const printed = (key: string) =>
  key.length === 1 ? key.toUpperCase() : key;

/**
 * Where a key must not act: the reader is typing, or a dialog or a menu has the keys. Enter is
 * a control's own wherever one has it, and a release's title link opens it the console's way.
 */
function isElsewhere(target: EventTarget, key: string): boolean {
  const el = target as HTMLElement;
  if (!el.closest) return false;
  if (el.isContentEditable) return true;
  if (["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)) return true;
  if (el.closest("[role=dialog],[role=menu],[role=listbox]")) return true;
  if (key !== "Enter") return false;
  if (el.closest("[data-release] a")) return false;
  return el.closest("a,button,[role=checkbox],[role=tab]") !== null;
}

/**
 * The console's single-key shortcuts, for its own root element, so they act only while the focus
 * is in the console, and only while the site's setting allows them (WCAG 2.1.4).
 */
export function useReleaseKeys(onKey: (action: KeyAction) => void) {
  const enabled = useShortcutsEnabled();
  return (event: KeyboardEvent<HTMLElement>) => {
    if (!enabled) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.defaultPrevented || isElsewhere(event.target, event.key)) return;
    const action = BY_KEY.get(event.key);
    if (!action) return;
    event.preventDefault();
    onKey(action);
  };
}

/** Every key the console answers to, from the table that binds them. */
export function ShortcutsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription className="sr-only">
            The keys the release console answers to
          </DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 text-ui">
          {Object.values(KEYS).map(({ key, label }) => (
            <div key={key} className="contents">
              <dt>{label}</dt>
              <dd className="justify-self-end">
                <Kbd>{printed(key)}</Kbd>
              </dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}
