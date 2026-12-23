import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NumberInput } from "../src/components/number-input.tsx";
import { drawn, partCascaded } from "./part-css.ts";

function Controlled(props: Partial<React.ComponentProps<typeof NumberInput>>) {
  const [value, setValue] = useState(props.value ?? 5);
  return (
    <NumberInput
      aria-label="Count"
      {...props}
      value={value}
      onValueChange={(next) => {
        setValue(next);
        props.onValueChange?.(next);
      }}
    />
  );
}

const field = () => screen.getByRole("spinbutton", { name: "Count" });

afterEach(() => vi.useRealTimers());

describe("NumberInput", () => {
  it("is a spinbutton that reports its value and range", () => {
    render(<Controlled min={0} max={10} />);
    expect(field().getAttribute("aria-valuenow")).toBe("5");
    expect(field().getAttribute("aria-valuemin")).toBe("0");
    expect(field().getAttribute("aria-valuemax")).toBe("10");
    expect((field() as HTMLInputElement).value).toBe("5");
  });

  it("steps with the arrow keys, Page Up and Down, Home and End", () => {
    const onValueChange = vi.fn();
    render(<Controlled min={0} max={50} onValueChange={onValueChange} />);
    fireEvent.keyDown(field(), { key: "ArrowUp" });
    expect(onValueChange).toHaveBeenLastCalledWith(6);
    fireEvent.keyDown(field(), { key: "ArrowDown" });
    fireEvent.keyDown(field(), { key: "ArrowDown" });
    expect(onValueChange).toHaveBeenLastCalledWith(4);
    fireEvent.keyDown(field(), { key: "PageUp" });
    expect(onValueChange).toHaveBeenLastCalledWith(14);
    fireEvent.keyDown(field(), { key: "End" });
    expect(onValueChange).toHaveBeenLastCalledWith(50);
    fireEvent.keyDown(field(), { key: "Home" });
    expect(onValueChange).toHaveBeenLastCalledWith(0);
  });

  it("stays within its range, and disables the button that would leave it", () => {
    const onValueChange = vi.fn();
    render(<Controlled value={10} max={10} onValueChange={onValueChange} />);
    fireEvent.keyDown(field(), { key: "ArrowUp" });
    expect(onValueChange).not.toHaveBeenCalled();
    expect(
      (screen.getByRole("button", { name: "Increase" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    expect(
      (screen.getByRole("button", { name: "Decrease" }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);
  });

  it("keeps typed text until blur, then holds it to the range and the step", () => {
    const onValueChange = vi.fn();
    render(
      <Controlled min={0} max={20} step={2} onValueChange={onValueChange} />,
    );
    fireEvent.change(field(), { target: { value: "1" } });
    expect((field() as HTMLInputElement).value).toBe("1");
    expect(onValueChange).not.toHaveBeenCalled();
    fireEvent.change(field(), { target: { value: "13" } });
    fireEvent.blur(field());
    expect(onValueChange).toHaveBeenLastCalledWith(14);
    expect((field() as HTMLInputElement).value).toBe("14");
    fireEvent.change(field(), { target: { value: "99" } });
    fireEvent.keyDown(field(), { key: "Enter" });
    expect(onValueChange).toHaveBeenLastCalledWith(20);
  });

  it("puts the value back when the text is no number", () => {
    const onValueChange = vi.fn();
    render(<Controlled onValueChange={onValueChange} />);
    fireEvent.change(field(), { target: { value: "ten" } });
    fireEvent.blur(field());
    expect(onValueChange).not.toHaveBeenCalled();
    expect((field() as HTMLInputElement).value).toBe("5");
  });

  it("reads a decimal comma, but not one that may group thousands", () => {
    const onValueChange = vi.fn();
    render(<Controlled value={1} step={0.25} onValueChange={onValueChange} />);
    fireEvent.change(field(), { target: { value: "1,5" } });
    fireEvent.keyDown(field(), { key: "Enter" });
    expect(onValueChange).toHaveBeenLastCalledWith(1.5);
    expect((field() as HTMLInputElement).value).toBe("1.5");
    fireEvent.change(field(), { target: { value: "-0,75" } });
    fireEvent.blur(field());
    expect(onValueChange).toHaveBeenLastCalledWith(-0.75);
    onValueChange.mockClear();
    fireEvent.change(field(), { target: { value: "1,000" } });
    fireEvent.blur(field());
    expect(onValueChange).not.toHaveBeenCalled();
    expect((field() as HTMLInputElement).value).toBe("-0.75");
  });

  it("offers a digit pad only to a field that cannot go below zero", () => {
    const modes = (
      [
        ["whole", { min: 0 }],
        ["fraction", { min: 0, step: 0.5 }],
        ["unbounded", {}],
        ["negative", { min: -10 }],
      ] as const
    ).map(([name, props]) => {
      render(<NumberInput aria-label={name} {...props} />);
      return screen.getByRole("spinbutton", { name }).getAttribute("inputmode");
    });
    expect(modes).toEqual(["numeric", "decimal", null, null]);
  });

  it("steps from typed text, not from the value before it", () => {
    const onValueChange = vi.fn();
    render(<Controlled onValueChange={onValueChange} />);
    fireEvent.change(field(), { target: { value: "8" } });
    fireEvent.keyDown(field(), { key: "ArrowUp" });
    expect(onValueChange).toHaveBeenLastCalledWith(9);
  });

  it("keeps a fractional step free of float noise", () => {
    const onValueChange = vi.fn();
    render(<Controlled value={0.2} step={0.1} onValueChange={onValueChange} />);
    fireEvent.keyDown(field(), { key: "ArrowUp" });
    expect(onValueChange).toHaveBeenLastCalledWith(0.3);
  });

  it("steps once per press of a button, and repeats while it is held", () => {
    vi.useFakeTimers();
    const onValueChange = vi.fn();
    render(<Controlled max={100} onValueChange={onValueChange} />);
    const increase = screen.getByRole("button", { name: "Increase" });
    fireEvent.pointerDown(increase, { button: 0, pointerType: "mouse" });
    expect(onValueChange).toHaveBeenLastCalledWith(6);
    expect(document.activeElement).toBe(field());
    act(() => vi.advanceTimersByTime(400 + 50 * 3));
    expect(onValueChange).toHaveBeenLastCalledWith(10);
    fireEvent.pointerUp(increase);
    // The click that follows a pointer's press steps nothing more.
    fireEvent.click(increase, { detail: 1 });
    act(() => vi.advanceTimersByTime(1000));
    expect(onValueChange).toHaveBeenLastCalledWith(10);
  });

  it("leaves the focus where it is under a finger, so no keyboard rises", () => {
    const onValueChange = vi.fn();
    render(<Controlled max={100} onValueChange={onValueChange} />);
    const increase = screen.getByRole("button", { name: "Increase" });
    for (const pointerType of ["touch", "pen"]) {
      const kept = fireEvent.pointerDown(increase, { button: 0, pointerType });
      fireEvent.pointerUp(increase, { pointerType });
      expect(kept).toBe(false);
      expect(document.activeElement).not.toBe(field());
    }
    expect(onValueChange).toHaveBeenLastCalledWith(7);
  });

  it("keeps the focus in the field it is already in under a finger", () => {
    const onValueChange = vi.fn();
    render(<Controlled onValueChange={onValueChange} />);
    act(() => field().focus());
    const increase = screen.getByRole("button", { name: "Increase" });
    fireEvent.pointerDown(increase, { button: 0, pointerType: "touch" });
    fireEvent.pointerUp(increase, { pointerType: "touch" });
    expect(onValueChange).toHaveBeenLastCalledWith(6);
    expect(document.activeElement).toBe(field());
  });

  it("steps on a click with no pointer behind it", () => {
    const onValueChange = vi.fn();
    render(<Controlled onValueChange={onValueChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Decrease" }), {
      detail: 0,
    });
    expect(onValueChange).toHaveBeenLastCalledWith(4);
  });

  it("leaves its value to itself with defaultValue", () => {
    render(<NumberInput aria-label="Count" defaultValue={3} />);
    fireEvent.keyDown(field(), { key: "ArrowUp" });
    expect((field() as HTMLInputElement).value).toBe("4");
  });

  it("does not step when disabled or read only", () => {
    const onValueChange = vi.fn();
    const { rerender } = render(
      <Controlled disabled onValueChange={onValueChange} />,
    );
    expect(
      (screen.getByRole("button", { name: "Increase" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    rerender(<Controlled readOnly onValueChange={onValueChange} />);
    fireEvent.keyDown(field(), { key: "ArrowUp" });
    expect(onValueChange).not.toHaveBeenCalled();
  });
  // Under a finger the two step buttons stand side by side at a touch target
  // each, three times the column they make under a mouse, and they take the
  // room out of a width the caller measured for a mouse: UI-480, where a
  // `w-20` font-size field was left 20px of typing room. So the field asks
  // for room enough to read its own range in, and the box, `min-content`,
  // adds the buttons and the border round it. happy-dom lays nothing out, so
  // what is held here is the asking, read from the CSS (part-css.ts).
  const room = () =>
    (
      document.querySelector("[data-slot=number-input]") as HTMLElement
    ).style.getPropertyValue("--orz-value-room");

  it("asks for room enough to read the longest value its range reaches", () => {
    const { unmount } = render(
      <NumberInput aria-label="Count" min={0} max={30} />,
    );
    expect(room()).toBe("2ch");
    unmount();
    render(<NumberInput aria-label="Port" min={0} max={65535} />);
    expect(room()).toBe("5ch");
  });

  it("counts a decimal point, its places and a minus sign as room too", () => {
    const { unmount } = render(
      <NumberInput aria-label="Speed" min={0.25} max={4} step={0.25} />,
    );
    expect(room()).toBe("4ch");
    unmount();
    render(<NumberInput aria-label="Offset" min={-120} max={12} />);
    expect(room()).toBe("4ch");
  });

  it("takes an end left open as three digits, with a sign below zero", () => {
    const { unmount } = render(<NumberInput aria-label="Count" min={0} />);
    expect(room()).toBe("3ch");
    unmount();
    render(<NumberInput aria-label="Offset" />);
    expect(room()).toBe("4ch");
  });

  it("asks for it only under a finger, and lets a wider caller through", () => {
    const { container } = render(
      <NumberInput aria-label="Count" min={0} max={30} className="w-32" />,
    );
    const box = container.querySelector(
      "[data-slot=number-input]",
    ) as HTMLElement;
    expect(partCascaded(box, "min-width", { touch: true })).toBe("min-content");
    expect(partCascaded(box, "min-width")).toBe("0");
    expect(partCascaded(box, "width")).toBe(
      drawn("number-input", "w-32", "width"),
    );
    // The room and the field's padding either side of it, the padding the
    // look gives the field, written once as `--orz-value-pad`.
    const asked = partCascaded(field(), "min-width", { touch: true }) ?? "";
    expect(asked).toMatch(
      /^calc\(var\(--orz-value-room\b.*\+ 2 \* var\(--orz-value-pad\b/,
    );
    expect(partCascaded(field(), "min-width")).toBe("0");
    for (const side of ["padding-left", "padding-right"])
      expect(partCascaded(field(), side)).toBe("var(--orz-value-pad)");
    expect(partCascaded(box, "--orz-value-pad")).toBe(
      drawn(
        "number-input",
        "[--orz-value-pad:--spacing(2.5)]",
        "--orz-value-pad",
      ),
    );
  });
});
