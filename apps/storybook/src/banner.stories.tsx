import { Banner } from "@orz/ui/components/banner";
import { Button } from "@orz/ui/components/button";
import { SearchInput } from "@orz/ui/components/search-input";
import { TabNav, TabNavLink } from "@orz/ui/components/tab-nav";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { SettingsIcon, SunIcon } from "lucide-react";

const FOLDERS = ["Inbox", "Sent", "Drafts"];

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
          className="ml-auto w-56"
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
