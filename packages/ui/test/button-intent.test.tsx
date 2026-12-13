import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button, buttonVariants } from "../src/components/button.tsx";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "../src/components/segmented-control.tsx";

const classesOf = (el: Element) => el.className.split(/\s+/);

describe("a button's intent", () => {
  it("stands the status colour in for the primary", () => {
    render(<Button intent="success">Approve</Button>);
    const button = screen.getByRole("button", { name: "Approve" });
    expect(button.dataset.intent).toBe("success");
    expect(classesOf(button)).toContain("[--primary:var(--success)]");
  });

  it("names the destructive colour danger", () => {
    render(
      <Button variant="secondary" intent="danger">
        Reject
      </Button>,
    );
    expect(classesOf(screen.getByRole("button", { name: "Reject" }))).toContain(
      "[--primary:var(--destructive)]",
    );
  });

  it("reverses a filled button's words out of the colour, not the primary's foreground", () => {
    render(<Button intent="warning">Request changes</Button>);
    const classes = classesOf(
      screen.getByRole("button", { name: "Request changes" }),
    );
    expect(classes).toContain("text-reversed");
    expect(classes).not.toContain("text-primary-foreground");
  });

  it("keeps an outline key grey, its icon in the colour and its words in the colour's ink", () => {
    render(
      <Button variant="outline" intent="success">
        Approve
      </Button>,
    );
    const classes = classesOf(screen.getByRole("button", { name: "Approve" }));
    expect(classes).toEqual(
      expect.arrayContaining([
        "bg-key",
        "text-tint-ink",
        "hover:text-tint-ink",
        "[&_svg]:text-primary",
      ]),
    );
    expect(classes).not.toContain("hover:text-foreground");
  });

  it("leaves a button without one in the primary", () => {
    render(<Button variant="secondary">Save draft</Button>);
    const button = screen.getByRole("button", { name: "Save draft" });
    expect(button.dataset.intent).toBeUndefined();
    expect(button.className).not.toContain("[--primary:");
  });

  it("draws destructive as the secondary button in the danger intent", () => {
    const set = (classes: string) => new Set(classes.split(/\s+/));
    expect(set(buttonVariants({ variant: "destructive" }))).toEqual(
      set(buttonVariants({ variant: "secondary", intent: "danger" })),
    );
  });
});

describe("a segment's intent", () => {
  it("holds the chosen segment in its colour's tint, and colours the others' icons", () => {
    render(
      <SegmentedControl aria-label="Verdict" defaultValue="approve">
        <SegmentedControlItem value="approve" intent="success">
          Approve
        </SegmentedControlItem>
        <SegmentedControlItem value="reject" intent="danger">
          Reject
        </SegmentedControlItem>
        <SegmentedControlItem value="comment">Comment</SegmentedControlItem>
      </SegmentedControl>,
    );
    const approve = screen.getByRole("button", { name: "Approve" });
    expect(approve.dataset.intent).toBe("success");
    expect(classesOf(approve)).toEqual(
      expect.arrayContaining([
        "[--primary:var(--success)]",
        "aria-pressed:bg-tint-chosen",
        "aria-pressed:border-tint-held-edge",
        "aria-pressed:text-tint-ink",
        "not-aria-pressed:[--segment-rest:1]",
        "[@container_style(--segment-rest:1)]:[&&_svg]:text-primary",
      ]),
    );
    expect(classesOf(approve)).not.toContain("aria-pressed:bg-key-held");
    const comment = screen.getByRole("button", { name: "Comment" });
    expect(classesOf(comment)).toContain("aria-pressed:bg-key-held");
    expect(comment.className).not.toContain("tint");
  });
});
