import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ConfirmDialog } from "../src/components/confirm-dialog.tsx";
import { drawn, partCascaded } from "./part-css.ts";

// A dialog's parts are set apart by the room between them: nothing rules the title or the footer
// off, and the footer is no band of its own. So a dialog whose title has nothing under it has no
// rule to spare and no empty band, whatever a caller leaves out.

const slot = (name: string) => {
  const el = document.querySelector<HTMLElement>(`[data-slot=${name}]`);
  if (el === null) throw new Error(`no ${name}`);
  return el;
};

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

describe("a dialog's title and footer", () => {
  it.each([
    ["nothing", {}],
    ["a description", { description: "The edits are lost." }],
    ["content", { children: <p>Two places link it.</p> }],
  ])("stand as far apart, and unruled, with %s between them", (_, props) => {
    render(confirm(props));
    expect(screen.getByRole("dialog").textContent).toContain(
      "Discard changes?",
    );
    for (const part of ["dialog-title", "dialog-footer"])
      for (const property of [
        "border-top-width",
        "border-bottom-width",
        "background-color",
      ])
        expect(
          partCascaded(slot(part), property),
          `${part} ${property}`,
        ).toBeUndefined();
    expect(partCascaded(slot("dialog-footer"), "margin-top")).toBe(
      drawn("dialog-footer", "mt-1", "margin-top"),
    );
  });
});
