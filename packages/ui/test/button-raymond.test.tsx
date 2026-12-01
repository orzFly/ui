import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "../src/components/button.tsx";

const classesOf = (el: Element) => el.className.split(/\s+/);

// A key's fill is the card stepped toward the words, and the face set as the
// card still steps: only the face itself keeps a push button level with the
// default one beside it, at rest, under the pointer and open on its menu.
describe("a push button under raymond", () => {
  it.each(["outline", "secondary", "destructive"] as const)(
    "draws %s on the face in every state",
    (variant) => {
      render(<Button variant={variant}>Use a passkey</Button>);
      expect(
        classesOf(screen.getByRole("button", { name: "Use a passkey" })),
      ).toEqual(
        expect.arrayContaining([
          "raymond:bg-(--3d-face)",
          "raymond:hover:bg-(--3d-face)",
          "raymond:aria-expanded:bg-(--3d-face)",
        ]),
      );
    },
  );
});
