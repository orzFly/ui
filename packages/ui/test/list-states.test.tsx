import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { List, ListItem } from "../src/components/list.tsx";

function row(props: React.ComponentProps<typeof ListItem>): HTMLElement {
  const { container } = render(
    <List purpose="listbox">
      <ListItem {...props} />
    </List>,
  );
  // biome-ignore lint/style/noNonNullAssertion: the list renders its one row
  return container.querySelector('[data-slot="list-item"]')!;
}

const STATES = ["current", "selected", "highlighted"] as const;

describe("a listbox row's states", () => {
  it.each(STATES)("writes data-%s only when it is set", (state) => {
    expect(row({}).hasAttribute(`data-${state}`)).toBe(false);
    const el = row({ [state]: true });
    for (const each of STATES) {
      expect(el.hasAttribute(`data-${each}`), each).toBe(each === state);
    }
  });

  // An open or highlighted row draws as that even when it is picked too: two
  // looks on one row would fight over its fill and its cue.
  it("draws a picked row only when it is neither open nor highlighted", () => {
    const classes = row({}).className.split(/\s+/);
    const picked = classes.filter((c) => c.includes("data-selected:"));
    expect(picked.length).toBeGreaterThan(0);
    for (const c of picked) {
      expect(c, c).toMatch(
        /data-selected:not-data-current:not-data-highlighted:/,
      );
    }
  });
});
