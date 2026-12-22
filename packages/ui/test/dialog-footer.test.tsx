import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "../src/components/button.tsx";
import { ConfirmDialog } from "../src/components/confirm-dialog.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../src/components/dialog.tsx";
import { drawn, partCascaded } from "./part-css.ts";

const footer = () => {
  const el = document.querySelector<HTMLElement>("[data-slot=dialog-footer]");
  if (el === null) throw new Error("no footer");
  return el;
};

/**
 * Whether the footer closes the gap above it and drops its rule, the title's standing for it:
 * its margin and its rule as the cascade gives them in the dialog as drawn, read from the
 * dialog's look (`partCascaded`), whose rule for it names the header before it.
 */
function closesUp(el: HTMLElement): boolean {
  const up = partCascaded(el, "margin-top");
  const rule = partCascaded(el, "border-top-width");
  if (up === undefined) {
    expect(rule, "the footer's own rule").toBe(
      drawn("dialog-footer", "border-t", "border-top-width"),
    );
    return false;
  }
  expect(up, "the gap closed").toBe(
    drawn("dialog-footer", "-mt-4", "margin-top"),
  );
  expect(rule, "the rule dropped").toBe(
    drawn("dialog-footer", "border-t-0", "border-top-width"),
  );
  return true;
}

const confirm = (props: Partial<Parameters<typeof ConfirmDialog>[0]>) => (
  <ConfirmDialog
    open
    onOpenChange={() => {}}
    title="Discard changes?"
    confirmLabel="Discard"
    cancelLabel="Keep editing"
    destructive
    onConfirm={() => {}}
    {...props}
  />
);

describe("DialogFooter under a header", () => {
  it("leaves no blank band under a title with nothing under it", () => {
    render(confirm({}));
    expect(screen.getByRole("dialog").textContent).toContain(
      "Discard changes?",
    );
    expect(closesUp(footer())).toBe(true);
  });

  it("keeps its gap and its rule under a description", () => {
    render(confirm({ description: "The edits are lost." }));
    expect(closesUp(footer())).toBe(false);
  });

  it("keeps its gap and its rule after content between them", () => {
    render(confirm({ children: <p>Two places link it.</p> }));
    expect(closesUp(footer())).toBe(false);
  });

  it("closes up under a description only a screen reader reads", () => {
    render(
      <Dialog open>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename</DialogTitle>
            <DialogDescription className="sr-only">
              Pick a new name.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>,
    );
    expect(closesUp(footer())).toBe(true);
  });
});
