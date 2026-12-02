import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Avatar, AvatarFallback } from "../src/components/avatar.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../src/components/select.tsx";

// A small avatar is as tall as a small trigger and fills a default one inside
// its border and bevel, so the trigger draws the avatar its chosen item shows
// at the line's height, as QueryBox's lead does. happy-dom compiles no
// Tailwind, so this holds the classes: they reach the avatar however deep the
// item put it, and under raymond give it the style's small size.

describe("SelectTrigger", () => {
  for (const size of ["sm", "default"] as const) {
    it(`draws the chosen item's avatar at the line's height (${size})`, () => {
      render(
        <Select defaultValue="alice">
          <SelectTrigger size={size} aria-label="Assignee">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="alice">
              <Avatar size="sm" aria-hidden>
                <AvatarFallback>A</AvatarFallback>
              </Avatar>
              Alice
            </SelectItem>
          </SelectContent>
        </Select>,
      );
      const trigger = screen.getByRole("combobox", { name: "Assignee" });
      expect(trigger.querySelector("[data-slot=avatar]")).not.toBeNull();
      const sizes = [...trigger.classList].filter((name) =>
        name.includes("data-[slot=avatar]"),
      );
      expect(sizes).toEqual([
        "**:data-[slot=avatar]:size-4.5",
        "raymond:**:data-[slot=avatar]:size-4",
      ]);
    });
  }
});
