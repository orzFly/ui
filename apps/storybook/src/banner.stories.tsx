import { Banner } from "@orz/ui/components/banner";
import { Button } from "@orz/ui/components/button";
import { SearchInput } from "@orz/ui/components/search-input";
import { TabNav, TabNavLink } from "@orz/ui/components/tab-nav";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { InfoIcon, SettingsIcon, SunIcon } from "lucide-react";
import { expect } from "storybook/test";

const FOLDERS = ["Inbox", "Sent", "Drafts"];

const LONG_NAME = `feature_${"retry_the_upload_".repeat(12)}once`;

const meta = {
  title: "ui/Primitives/Banner",
  component: Banner,
  parameters: { guidelines: "/guidelines/foundations/composition/" },
} satisfies Meta<typeof Banner>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {
  args: {
    className: "flex h-14 items-center gap-6 px-5",
    children: (
      <>
        <span className="font-semibold text-ui">Mail</span>
        <TabNav aria-label="Folders">
          {FOLDERS.map((folder) => (
            <TabNavLink
              key={folder}
              href={`#${folder.toLowerCase()}`}
              current={folder === "Inbox"}
            >
              {folder}
            </TabNavLink>
          ))}
        </TabNav>
        <SearchInput
          aria-label="Search mail"
          placeholder="Search"
          className="ms-auto w-56"
        />
        <Button variant="ghost" size="icon" aria-label="Theme">
          <SunIcon />
        </Button>
        <Button variant="ghost" size="icon" aria-label="Settings">
          <SettingsIcon />
        </Button>
      </>
    ),
  },
};

/**
 * A name longer than the bar is wide breaks in it, loose in a bar laid out as a row and in an element of
 * its own there. The page is never wider than the window for one.
 */
export const LongWord: Story = {
  tags: ["edge", "!autodocs"],
  render: () => (
    <div className="grid grid-cols-1 gap-4">
      <Banner className="flex items-center gap-3 px-5 py-2">
        <InfoIcon className="size-4 shrink-0" />
        {LONG_NAME}
      </Banner>
      <Banner className="flex items-center gap-3 px-5 py-2">
        <span className="font-semibold">{LONG_NAME}</span>
      </Banner>
      <Banner className="px-5 py-2">{LONG_NAME}</Banner>
    </div>
  ),
  play: async ({ canvas, canvasElement }) => {
    for (const words of canvas.getAllByText(LONG_NAME)) {
      const bar = words.closest(".orz-banner") as HTMLElement;
      expect(bar.scrollWidth).toBe(bar.clientWidth);
    }
    // A bar that has grown as wide as the name holds it too, so the page is asked as well.
    const page = canvasElement.ownerDocument.documentElement;
    expect(page.scrollWidth).toBe(page.clientWidth);
  },
};
