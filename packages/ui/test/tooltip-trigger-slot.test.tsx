import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Button } from "../src/components/button.tsx";
import { CopyButton } from "../src/components/copy-button.tsx";
import {
  Dialog,
  DialogCloseButton,
  DialogContent,
  DialogTitle,
  DialogTitleBar,
} from "../src/components/dialog.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../src/components/dropdown-menu.tsx";
import { MediaControls } from "../src/components/media-controls.tsx";
import {
  Reorder,
  ReorderButtons,
  ReorderItem,
} from "../src/components/reorder.tsx";
import { CommandTooltip, ToolbarButton } from "../src/components/toolbar.tsx";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "../src/components/tooltip.tsx";
import { stubToolbarLayout } from "./stub-toolbar-layout.ts";

const slot = (name: string) =>
  screen.getByRole("button", { name }).getAttribute("data-slot");

describe("a tooltip's trigger", () => {
  it("is its own button, slotted as one, without asChild", () => {
    render(
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger>Help</TooltipTrigger>
          <TooltipContent>More</TooltipContent>
        </Tooltip>
      </TooltipProvider>,
    );
    expect(slot("Help")).toBe("tooltip-trigger");
  });

  it("leaves the element it lends itself to its own slot", () => {
    render(
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button aria-label="Bold" />
          </TooltipTrigger>
          <TooltipContent>Bold</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <button type="button" data-slot="media-marker" aria-label="Intro" />
          </TooltipTrigger>
          <TooltipContent>Intro</TooltipContent>
        </Tooltip>
      </TooltipProvider>,
    );
    expect(slot("Bold")).toBe("button");
    expect(slot("Intro")).toBe("media-marker");
  });

  it("slots a command alike whether its tooltip is on or not", () => {
    render(
      <>
        <CommandTooltip enabled text="Undo">
          <Button aria-label="Undo" />
        </CommandTooltip>
        <CommandTooltip enabled={false} text="Redo">
          <Button aria-label="Redo" />
        </CommandTooltip>
      </>,
    );
    expect(slot("Undo")).toBe("button");
    expect(slot("Redo")).toBe("button");
  });

  it("passes on the slot of a trigger around it", () => {
    render(
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <CommandTooltip enabled text="Sort">
            <Button aria-label="Sort" />
          </CommandTooltip>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>Newest</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    expect(slot("Sort")).toBe("dropdown-menu-trigger");
  });
});

describe("a part that wraps its button in a tooltip", () => {
  let layout: ReturnType<typeof stubToolbarLayout> | undefined;
  afterEach(() => {
    layout?.restore();
    layout = undefined;
  });

  it("keeps a DialogCloseButton in a DialogTitleBar the dialog's close", async () => {
    layout = stubToolbarLayout(1000);
    render(
      <Dialog open>
        <DialogContent showCloseButton={false} aria-describedby={undefined}>
          <DialogTitleBar aria-label="History">
            <DialogTitle>History</DialogTitle>
            <ToolbarButton aria-label="Wrap">
              <svg aria-hidden />
            </ToolbarButton>
            <DialogCloseButton />
          </DialogTitleBar>
        </DialogContent>
      </Dialog>,
    );
    await act(async () => {});
    const close = screen.getByRole("button", { name: "Close" });
    expect(close.getAttribute("data-slot")).toBe("dialog-close");
    expect(document.querySelector("[data-slot=dialog-close]")).toBe(close);
  });

  it("keeps a CopyButton, the media controls and a row's move buttons buttons", () => {
    render(
      <>
        <CopyButton text="a" />
        <MediaControls
          playing={false}
          time={0}
          duration={60}
          speed={1}
          onToggle={() => {}}
          onSeek={() => {}}
          onSpeed={() => {}}
          pictureInPicture={{ active: false, onToggle: () => {} }}
          fullscreen={{ active: false, onToggle: () => {} }}
        />
        <Reorder items={["a", "b"]} onMove={() => {}}>
          {["a", "b"].map((id) => (
            <ReorderItem key={id} id={id} name={id}>
              <ReorderButtons />
            </ReorderItem>
          ))}
        </Reorder>
      </>,
    );
    for (const name of [
      "Copy",
      "Play",
      "Picture in picture",
      "Full screen",
      "Move a up",
      "Move a down",
    ])
      expect([name, slot(name)]).toEqual([name, "button"]);
    expect(document.querySelector("[data-slot=tooltip-trigger]")).toBeNull();
  });
});
