import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PasswordInput } from "../src/components/password-input.tsx";
import { readPart } from "../src/names/index.ts";
import { partCascaded } from "./part-css.ts";

const field = () =>
  document.querySelector<HTMLInputElement>(
    "[data-slot=password-input-field]",
  ) as HTMLInputElement;
const toggle = () => screen.getByRole("button", { name: "Show password" });

describe("PasswordInput", () => {
  it("shows what was typed while its button is pressed, and hides it again", () => {
    render(<PasswordInput aria-label="Password" defaultValue="hunter22" />);
    expect(field().type).toBe("password");
    expect(toggle().getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(toggle());
    expect(field().type).toBe("text");
    expect(toggle().getAttribute("aria-pressed")).toBe("true");
    expect(field().value).toBe("hunter22");
    fireEvent.click(toggle());
    expect(field().type).toBe("password");
    expect(toggle().getAttribute("aria-pressed")).toBe("false");
    expect(field().value).toBe("hunter22");
  });

  it("keeps the focus and the selection in the field under a pointer", () => {
    render(<PasswordInput aria-label="Password" defaultValue="hunter22" />);
    act(() => field().focus());
    field().setSelectionRange(2, 5);
    const kept = fireEvent.pointerDown(toggle(), { button: 0 });
    expect(kept).toBe(false);
    expect(fireEvent.mouseDown(toggle(), { button: 0 })).toBe(false);
    fireEvent.click(toggle());
    expect(field().type).toBe("text");
    expect(document.activeElement).toBe(field());
    expect([field().selectionStart, field().selectionEnd]).toEqual([2, 5]);
  });

  it("keeps the focus on its button under the keyboard", () => {
    render(<PasswordInput aria-label="Password" />);
    act(() => toggle().focus());
    fireEvent.click(toggle());
    expect(field().type).toBe("text");
    expect(document.activeElement).toBe(toggle());
  });

  it("points its button at the field, by the field's own id or one of its own", () => {
    const { unmount } = render(
      <PasswordInput aria-label="Password" id="sign-in-password" />,
    );
    expect(toggle().getAttribute("aria-controls")).toBe("sign-in-password");
    expect(field().id).toBe("sign-in-password");
    unmount();
    render(<PasswordInput aria-label="Password" />);
    expect(field().id).not.toBe("");
    expect(toggle().getAttribute("aria-controls")).toBe(field().id);
  });

  it("hides what was typed when its form is submitted", () => {
    render(
      <form onSubmit={(event) => event.preventDefault()}>
        <PasswordInput aria-label="Password" defaultValue="hunter22" />
      </form>,
    );
    fireEvent.click(toggle());
    expect(field().type).toBe("text");
    fireEvent.submit(field().form as HTMLFormElement);
    expect(field().type).toBe("password");
    expect(toggle().getAttribute("aria-pressed")).toBe("false");
  });

  it("disables its button with the field", () => {
    render(<PasswordInput aria-label="Password" disabled />);
    expect(field().disabled).toBe(true);
    expect((toggle() as HTMLButtonElement).disabled).toBe(true);
  });

  // Inside the well, on touch an xs button with an xs one's room (Button's
  // field button), its icon moved down to the well's lit middle.
  it("draws its button as a button inside a field's well", () => {
    render(<PasswordInput aria-label="Password" />);
    expect(readPart(toggle(), "field-button")).not.toBeNull();
    const icon = toggle().querySelector("svg") as Element;
    expect(partCascaded(icon, "--tw-translate-y")).toBe(
      "var(--orz-sunken-centre)",
    );
  });

  it("places its box by className and gives the field everything else", () => {
    const { container } = render(
      <PasswordInput
        aria-label="Password"
        className="w-64"
        autoComplete="current-password"
        aria-invalid
        name="password"
      />,
    );
    const box = container.querySelector<HTMLElement>(
      "[data-slot=password-input]",
    );
    expect(box?.classList.contains("w-64")).toBe(true);
    expect(field().classList.contains("w-64")).toBe(false);
    expect(field().getAttribute("autocomplete")).toBe("current-password");
    expect(field().getAttribute("aria-invalid")).toBe("true");
    expect(field().name).toBe("password");
    expect(screen.getByLabelText("Password")).toBe(field());
  });
});
