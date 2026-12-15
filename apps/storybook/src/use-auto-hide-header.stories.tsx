import { Pane } from "@orz/ui/components/pane";
import { useAutoHideHeader } from "@orz/ui/hooks/viewport-chrome";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useRef } from "react";

const USAGE = `import { useAutoHideHeader } from "@orz/ui/hooks/viewport-chrome";
import { SM_UP, useMediaQuery } from "@orz/ui/hooks/use-media-query";
import { useRef } from "react";

function Page() {
  const header = useRef<HTMLElement>(null);
  useAutoHideHeader(header, !useMediaQuery(SM_UP));
  return (
    <>
      <header
        ref={header}
        data-header-follow=""
        className="sticky"
        style={{ top: "calc(var(--vv-top, 0px) - var(--header-hide, 0px))" }}
      >
        …
      </header>
      <main>…</main>
    </>
  );
}`;

const FRAMED = `import { Pane } from "@orz/ui/components/pane";
import { useAutoHideHeader } from "@orz/ui/hooks/viewport-chrome";
import { SM_UP, useMediaQuery } from "@orz/ui/hooks/use-media-query";
import { useRef } from "react";

function Page() {
  const header = useRef<HTMLElement>(null);
  useAutoHideHeader(header, !useMediaQuery(SM_UP));
  return (
    // Marked as the header is, the frame reads its offset too.
    <Pane
      variant="viewport"
      data-header-follow=""
      className="min-h-dvh [--viewport-top:3.5rem]"
    >
      <Pane
        variant="banner"
        asChild
        className="sticky z-40 h-14"
        style={{ top: "calc(var(--vv-top, 0px) - var(--header-hide, 0px))" }}
      >
        <header ref={header} data-header-follow="">
          …
        </header>
      </Pane>
      <main>…</main>
    </Pane>
  );
}`;

const meta = {
  title: "ui/Hooks/useAutoHideHeader",
  parameters: {
    guidelines: "/guidelines/platforms/touch-and-mobile/",
    layout: "fullscreen",
    // The header sticks to the window and slides with its scroll; drawn
    // inline, it would stick in the docs page and ride that.
    docs: { story: { inline: false, iframeHeight: 480 } },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const PARAGRAPHS = Array.from({ length: 60 }, (_, i) => i + 1);

/**
 * Scroll down and the header slides away with the page; scroll up and it comes
 * back. Let go half way and it settles fully in or out. Enabled at every width
 * here, so a wheel shows it too; an app enables it on a phone only.
 */
export const Usage: Story = {
  parameters: { docs: { source: { code: USAGE, language: "tsx" } } },
  render: function Render() {
    const header = useRef<HTMLElement>(null);
    useAutoHideHeader(header, true);
    return (
      <>
        <Pane
          variant="banner"
          edge="bottom"
          asChild
          className="sticky z-10 flex h-14 items-center px-4"
          style={{ top: "calc(var(--vv-top, 0px) - var(--header-hide, 0px))" }}
        >
          <header ref={header} data-header-follow="">
            Header
          </header>
        </Pane>
        <main className="grid gap-2 p-4">
          {PARAGRAPHS.map((n) => (
            <p key={n}>Paragraph {n}</p>
          ))}
        </main>
      </>
    );
  },
};

/**
 * In a frame round the window, marked `data-header-follow` as the header is,
 * the frame's top edge slides away with the header and comes back with it.
 */
export const Framed: Story = {
  parameters: { docs: { source: { code: FRAMED, language: "tsx" } } },
  render: function Render() {
    const header = useRef<HTMLElement>(null);
    useAutoHideHeader(header, true);
    return (
      <Pane
        variant="viewport"
        data-header-follow=""
        className="min-h-dvh [--viewport-top:3.5rem]"
      >
        <Pane
          variant="banner"
          asChild
          className="sticky z-40 flex h-14 items-center px-4"
          style={{ top: "calc(var(--vv-top, 0px) - var(--header-hide, 0px))" }}
        >
          <header ref={header} data-header-follow="">
            Header
          </header>
        </Pane>
        <main className="grid gap-2 p-4">
          {PARAGRAPHS.map((n) => (
            <p key={n}>Paragraph {n}</p>
          ))}
        </main>
      </Pane>
    );
  },
};
