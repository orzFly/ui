import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ConfirmDialog } from "../src/components/confirm-dialog.tsx";
import { drawn, partCascaded, partDeclaration, putAway } from "./part-css.ts";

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

// Between the title and the buttons, so that both stay in sight on a phone with its keyboard up (UI-777).
describe("what a ConfirmDialog holds", () => {
  const body = () => document.querySelector('[data-slot="dialog-body"]');

  it("is in a body that scrolls while a keyboard is up, spaced as the dialog's own parts are", () => {
    render(
      confirm({
        children: (
          <>
            <p>Two places link it.</p>
            <p>Both keep working.</p>
          </>
        ),
      }),
    );
    const el = body() as Element;
    expect(el.nextElementSibling).toBe(slot("dialog-footer"));
    expect(partDeclaration(el, "overflow")?.value).toBe("visible");
    slot("dialog-content").setAttribute("data-over-keyboard", "");
    expect(partDeclaration(el, "overflow")).toBeUndefined();
    expect(partDeclaration(el, "overflow-y")?.value).toBe("auto");
    expect(partCascaded(el, "display")).toBe("flex");
    expect(partCascaded(el, "gap")).toBe("inherit");
  });

  it.each([
    ["nothing", undefined],
    ["a condition that does not hold", false],
  ])("is no body with %s in it", (_, children) => {
    render(confirm({ children }));
    expect(body()).toBeNull();
  });

  it("takes no room where the component in it draws nothing", () => {
    const Nothing = () => null;
    render(confirm({ children: <Nothing /> }));
    expect(putAway(body() as Element)).toBe(true);
  });
});
