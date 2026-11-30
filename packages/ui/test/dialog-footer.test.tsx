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

const footer = () => {
  const el = document.querySelector<HTMLElement>("[data-slot=dialog-footer]");
  if (el === null) throw new Error("no footer");
  return el;
};

/**
 * The selector under which the footer's classes give it `utility`, as Tailwind writes an
 * arbitrary variant `[…&]:utility`: happy-dom compiles no Tailwind, so the variant's own
 * selector is matched against the dialog as drawn.
 */
function variantFor(el: HTMLElement, utility: string): string | undefined {
  const name = [...el.classList].find(
    (each) => each.startsWith("[") && each.endsWith(`]:${utility}`),
  );
  return name
    ?.slice(1, -(utility.length + 2))
    .replaceAll("_", " ")
    .replaceAll("&", "[data-slot=dialog-footer]");
}

/** Whether the footer closes the gap above it and drops its rule, the title's standing for it. */
function closesUp(el: HTMLElement): boolean {
  const up = variantFor(el, "-mt-4");
  const rule = variantFor(el, "border-t-0");
  expect(up, "the footer's class for closing the gap").toBeDefined();
  expect(rule).toBe(up);
  return el.matches(up as string);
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
