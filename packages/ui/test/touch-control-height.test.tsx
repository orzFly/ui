import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  BUTTON_IN_FIELD,
  Button,
  buttonVariants,
} from "../src/components/button.tsx";
import { Input } from "../src/components/input.tsx";
import { PasswordInput } from "../src/components/password-input.tsx";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "../src/components/segmented-control.tsx";
import {
  Select,
  SelectTrigger,
  SelectValue,
} from "../src/components/select.tsx";
import {
  Toolbar,
  ToolbarButton,
  ToolbarSearch,
} from "../src/components/toolbar.tsx";
import { box, FIELD_TOUCH as field, token } from "./control-box.ts";
import { stubToolbarLayout } from "./stub-toolbar-layout.ts";

// On touch a field is a field's height, for its 16px text, and every control
// beside it is drawn as tall, so a row of them lines up; a button inside a
// field's well stays small enough for the well to hold it.

let layout: ReturnType<typeof stubToolbarLayout>;
beforeEach(() => {
  layout = stubToolbarLayout(1000);
});
afterEach(() => layout.restore());

const settle = () => act(async () => {});
const coarse = { pointer: "coarse" } as const;

function Icon() {
  return <svg aria-hidden />;
}

const KEYS = [
  "default",
  "outline",
  "secondary",
  "ghost",
  "destructive",
] as const;
const SIZES = ["xs", "sm", "default", "lg"] as const;
const ICON_SIZES = ["icon-xs", "icon-sm", "icon", "icon-lg"] as const;

describe("on touch", () => {
  it("a field is a field's height", () => {
    render(<Input aria-label="Name" />);
    expect(box(screen.getByRole("textbox"), coarse).height).toBe(field);
  });

  it.each(KEYS)(
    "every size of the %s button is as tall, an icon one square",
    (variant) => {
      render(
        [...SIZES, ...ICON_SIZES].map((size) => (
          <Button key={size} variant={variant} size={size}>
            {size}
          </Button>
        )),
      );
      for (const button of screen.getAllByRole("button")) {
        expect(box(button, coarse).height).toBe(field);
      }
    },
  );

  it("a link keeps the height of its size", () => {
    for (const size of SIZES) {
      const classes = buttonVariants({ variant: "link", size });
      const el = document.createElement("button");
      el.className = classes;
      expect(box(el, coarse).height).toBe(box(el).height);
    }
  });

  it("a Select trigger and a segmented control at every size are as tall", () => {
    render(
      <>
        {(["sm", "default"] as const).map((size) => (
          <Select key={size} defaultValue="a">
            <SelectTrigger size={size} aria-label={`Select ${size}`}>
              <SelectValue />
            </SelectTrigger>
          </Select>
        ))}
        {(["xs", "sm", "default"] as const).map((size) => (
          <SegmentedControl
            key={size}
            size={size}
            aria-label={`View ${size}`}
            defaultValue="a"
          >
            <SegmentedControlItem value="a">A</SegmentedControlItem>
            <SegmentedControlItem value="b">B</SegmentedControlItem>
          </SegmentedControl>
        ))}
      </>,
    );
    for (const trigger of document.querySelectorAll(
      "[data-slot=select-trigger]",
    )) {
      expect(box(trigger, coarse).height).toBe(field);
    }
    for (const track of document.querySelectorAll(
      "[data-slot=segmented-control]",
    )) {
      expect(box(track, coarse).height).toBe(field);
    }
  });

  it.each(["xs", "sm", "default"] as const)(
    "a search and the commands of a %s bar are one height, its clear button inside its border",
    async (size) => {
      render(
        <Toolbar aria-label="Issues" size={size}>
          <ToolbarSearch label="Search issues" defaultValue="bug" />
          <ToolbarButton aria-label="Archive">
            <Icon />
          </ToolbarButton>
          <ToolbarButton>New issue</ToolbarButton>
        </Toolbar>,
      );
      await settle();
      expect(box(screen.getByRole("searchbox"), coarse).height).toBe(field);
      for (const name of ["Archive", "New issue"]) {
        expect(box(screen.getByRole("button", { name }), coarse).height).toBe(
          field,
        );
      }
      const clear = box(screen.getByRole("button", { name: "Clear" }), coarse);
      expect(clear.height).toBeLessThanOrEqual(field - 2);
      // An xs button, as in any field, an xs bar's included, whose own
      // smaller size is for a mouse.
      expect(clear.height).toBe(token("spacing-control-xs"));
    },
  );

  it("a button given BUTTON_IN_FIELD, a password's eye among them, fits inside a field's border", () => {
    render(
      <>
        <PasswordInput aria-label="Password" />
        <Button size="icon-xs" aria-label="Clear" className={BUTTON_IN_FIELD}>
          <Icon />
        </Button>
      </>,
    );
    for (const name of ["Show password", "Clear"]) {
      const { height } = box(screen.getByRole("button", { name }), coarse);
      expect(height ?? 0).toBeLessThanOrEqual(field - 2);
    }
  });
});
