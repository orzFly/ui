import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { SearchInput } from "../src/components/search-input.tsx";
import { cls, readPart } from "../src/names/index.ts";
import { partCascaded, partDeclaration } from "./part-css.ts";

const field = () =>
  document.querySelector<HTMLInputElement>(
    "[data-slot=search-input-field]",
  ) as HTMLInputElement;
const clear = () => screen.queryByRole("button", { name: "Clear" });

describe("SearchInput", () => {
  it("stands its clear button only while there is something to clear", () => {
    render(<SearchInput aria-label="Search" />);
    expect(clear()).toBeNull();
    fireEvent.change(field(), { target: { value: "readme" } });
    expect(clear()).not.toBeNull();
    fireEvent.change(field(), { target: { value: "" } });
    expect(clear()).toBeNull();
  });

  it("empties the field and leaves the reader in it", () => {
    render(<SearchInput aria-label="Search" defaultValue="readme" />);
    act(() => field().focus());
    fireEvent.click(clear() as HTMLElement);
    expect(field().value).toBe("");
    expect(document.activeElement).toBe(field());
    expect(clear()).toBeNull();
  });

  it("tells the owner what was typed and what was cleared", () => {
    const seen: string[] = [];
    function Owner() {
      const [query, setQuery] = useState("readme");
      return (
        <SearchInput
          aria-label="Search"
          value={query}
          onValueChange={(next) => {
            seen.push(next);
            setQuery(next);
          }}
        />
      );
    }
    render(<Owner />);
    fireEvent.change(field(), { target: { value: "readme.md" } });
    fireEvent.click(clear() as HTMLElement);
    expect(seen).toEqual(["readme.md", ""]);
    expect(field().value).toBe("");
  });

  // The browser draws one of its own for `type="search"`, which the field
  // hides: search-cancel-button.test.tsx, engine by engine.
  it("searches, and draws the clear button the browser does not", () => {
    render(<SearchInput aria-label="Search" defaultValue="readme" />);
    expect(field().type).toBe("search");
    expect(screen.getByRole("searchbox")).toBe(field());
    const hidden = partDeclaration(field(), "display", {
      pseudo: "::-webkit-search-cancel-button",
    });
    expect(hidden?.value).toBe("none");
    // In the base, so with the look turned off too, as the clear button stays.
    expect(hidden?.layer).toBe("orz.base");
  });

  // Inside the well, on touch an xs button with an xs one's room (Button's
  // field button), its icon moved down to the well's lit middle.
  it("draws its clear button as a button inside a field's well", () => {
    render(<SearchInput aria-label="Search" defaultValue="readme" />);
    const button = clear() as HTMLElement;
    expect(readPart(button, "field-button")).not.toBeNull();
    const icon = button.querySelector("svg") as Element;
    expect(partCascaded(icon, "--tw-translate-y")).toBe(
      "var(--orz-sunken-centre)",
    );
  });

  // On a masthead the well's edge is a step over the bar; off one it keeps the
  // page's. Its own look's step wins over the one the bar gives what it holds
  // directly (`on-masthead`), as it does further in.
  it("steps its edge over a masthead's bar", () => {
    const { container, unmount } = render(
      <div className={cls("orz-masthead")}>
        <SearchInput aria-label="Search" />
      </div>,
    );
    const box = container.querySelector("[data-slot=search-input]") as Element;
    expect(partDeclaration(box, "--orz-input")?.selector).toBe(
      ".orz-masthead .orz-search-input",
    );
    expect(partCascaded(box, "--orz-input")).toMatch(
      /^oklch\(from var\(--orz-masthead-band\b.* calc\(l \+ 0?\.1\) c h\)$/,
    );
    unmount();
    const off = render(<SearchInput aria-label="Search" />).container;
    expect(
      partCascaded(
        off.querySelector("[data-slot=search-input]") as Element,
        "--orz-input",
      ),
    ).toBeUndefined();
  });

  it("rests its button with the field", () => {
    render(<SearchInput aria-label="Search" defaultValue="readme" disabled />);
    expect(field().disabled).toBe(true);
    expect((clear() as HTMLButtonElement).disabled).toBe(true);
  });

  it("places its box by className and gives the field everything else", () => {
    const { container } = render(
      <SearchInput
        aria-label="Search"
        className="w-64"
        placeholder="Search files…"
        name="q"
        enterKeyHint="search"
      />,
    );
    const box = container.querySelector<HTMLElement>(
      "[data-slot=search-input]",
    );
    expect(box?.classList.contains("w-64")).toBe(true);
    expect(field().classList.contains("w-64")).toBe(false);
    expect(field().placeholder).toBe("Search files…");
    expect(field().name).toBe("q");
    expect(field().getAttribute("enterkeyhint")).toBe("search");
    expect(screen.getByLabelText("Search")).toBe(field());
  });
});
