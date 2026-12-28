import { type ContentRenderer, ContentRenderers } from "@orz/ui-content";
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { partCascaded } from "../../ui/test/part-css.ts";
import { Markdown, type MarkdownPlugin, markdownEmbeds } from "../src/index.ts";

const boxes = () => screen.getAllByRole("checkbox") as HTMLInputElement[];
/** Each box is found by its name, which is what a screen reader is given. */
const named = (...names: string[]) => {
  expect(boxes()).toHaveLength(names.length);
  for (const [i, name] of names.entries())
    expect(screen.getAllByRole("checkbox", { name })).toContain(boxes()[i]);
};

describe("a task's box", () => {
  it("is named by the words after it", () => {
    render(<Markdown>{"- [ ] one\n- [x] two"}</Markdown>);
    named("one", "two");
    expect(boxes().map((box) => box.checked)).toEqual([false, true]);
    expect(boxes().every((box) => box.disabled)).toBe(true);
  });

  // Of the ways to name it, the one a screen reader reads once: named by an attribute, or by the id of
  // the words, the line is heard as the box's name and again as text (UI-687).
  it("shares a label with them, whose words no attribute repeats", () => {
    const { container } = render(<Markdown>{"- [ ] one"}</Markdown>);
    const label = container.querySelector("li > label") as HTMLLabelElement;
    expect(label.control).toBe(boxes()[0]);
    expect(label.textContent).toBe(" one");
    expect(container.querySelector("[aria-label], [aria-labelledby]")).toBe(
      null,
    );
  });

  it("leaves the tasks under it out of its name", () => {
    render(
      <Markdown>
        {"- [x] outer\n  - [ ] inner\n    - deeper\n- [ ] last"}
      </Markdown>,
    );
    named("outer", "inner", "last");
  });

  it("is named by its first line where its item holds more", () => {
    const { container } = render(
      <Markdown>
        {
          "- [ ] first\n\n  second\n\n  - [ ] under\n\n- [ ] `code`\n  ```\n  x\n  ```"
        }
      </Markdown>,
    );
    named("first", "under", "code");
    expect(container.querySelector("li > p > label")).not.toBeNull();
    expect(container.querySelector("label :is(p, ul, pre)")).toBeNull();
  });

  it("takes in what the words are written with", () => {
    render(
      <Markdown>{"1. [ ] read **the** [guide](/g) and `run` it"}</Markdown>,
    );
    named("read the guide and run it");
  });

  it("is still named where a plugin draws the box, and is ticked by its words", () => {
    const plugin: MarkdownPlugin = {
      name: "ticks",
      components: {
        input: function Tick({ Next, node: _, ...props }) {
          const [on, setOn] = useState(props.checked === true);
          return (
            <Next
              {...props}
              disabled={false}
              checked={on}
              onChange={() => setOn(!on)}
            />
          );
        },
      },
    };
    const plugins = [plugin];
    render(<Markdown plugins={plugins}>{"- [ ] one"}</Markdown>);
    named("one");
    fireEvent.click(screen.getByText("one"));
    expect(boxes()[0]?.checked).toBe(true);
  });

  it("shows the text's own pointer over the words", () => {
    const { container } = render(<Markdown>{"- [ ] one"}</Markdown>);
    // A browser gives a label an arrow, where the words may be selected.
    const label = container.querySelector("label") as Element;
    expect(partCascaded(label, "cursor")).toBe("auto");
  });
});

describe("a task with a picture", () => {
  const card: ContentRenderer = {
    name: "card",
    display: "block",
    accepts: () => true,
    Component: ({ source }) => (
      <div data-card={source.kind === "file" ? source.name : ""} />
    ),
  };
  const RENDERERS = [card];
  const embeds = [
    markdownEmbeds({
      resolve: (href) =>
        href.startsWith("files/")
          ? { kind: "file", name: href.slice(6), url: href }
          : null,
    }),
  ];
  const draw = (text: string) =>
    render(
      <ContentRenderers renderers={RENDERERS}>
        <Markdown plugins={embeds}>{text}</Markdown>
      </ContentRenderers>,
    );

  // A block, which neither a label nor a paragraph can hold.
  it.each([
    ["in a tight list", "- [ ] see ![shot](files/a.png)"],
    ["in a loose one", "- [ ] see ![shot](files/a.png)\n\n- [ ] more"],
  ])("leaves it the room to be drawn as a block, %s", (_, text) => {
    const { container } = draw(text);
    const card = container.querySelector('[data-card="a.png"]');
    expect(card).not.toBeNull();
    expect(card?.closest("label, p")).toBeNull();
    expect(boxes()[0]?.labels?.[0]?.textContent?.trim()).toBe("see");
  });

  it("is named by the picture's words where it has none before it", () => {
    const { container } = draw("- [ ] ![the new board](files/a.png) at last");
    named("the new board at last");
    expect(container.querySelector("label")).toBeNull();
  });
});
