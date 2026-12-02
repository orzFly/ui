import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { UnsavedChangesDialog } from "../src/components/unsaved-changes-dialog.tsx";

/** A control that asks before it leaves, as a blocked navigation does. */
function Guarded({
  onProceed = () => {},
  onStay = () => {},
}: {
  onProceed?: () => void;
  onStay?: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Settings
      </button>
      <UnsavedChangesDialog
        open={open}
        onProceed={() => {
          setOpen(false);
          onProceed();
        }}
        onStay={() => {
          setOpen(false);
          onStay();
        }}
      />
    </>
  );
}

const keep = () => screen.getByRole("button", { name: "Keep editing" });

describe("UnsavedChangesDialog", () => {
  it("opens with the focus on Keep editing, not on Discard and leave", async () => {
    render(
      <UnsavedChangesDialog open onProceed={() => {}} onStay={() => {}} />,
    );

    await waitFor(() => expect(document.activeElement).toBe(keep()));
  });

  // happy-dom turns no Enter into a click; the click on the focused button
  // stands for the one a browser makes of a stray Enter or Space.
  it("keeps the work when the focused button is pressed right away", async () => {
    const onProceed = vi.fn();
    const onStay = vi.fn();
    render(<Guarded onProceed={onProceed} onStay={onStay} />);
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    await waitFor(() => expect(document.activeElement).toBe(keep()));

    fireEvent.click(document.activeElement as HTMLElement);

    expect(onStay).toHaveBeenCalledOnce();
    expect(onProceed).not.toHaveBeenCalled();
  });

  it.each([
    ["Escape", () => fireEvent.keyDown(document, { key: "Escape" })],
    ["Keep editing", () => fireEvent.click(keep())],
  ])("hands the focus back to what opened it on %s", async (_name, stay) => {
    render(<Guarded />);
    const opener = screen.getByRole("button", { name: "Settings" });
    opener.focus();
    fireEvent.click(opener);
    await waitFor(() => expect(document.activeElement).toBe(keep()));

    stay();

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(opener));
  });
});
