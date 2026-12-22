import { INBOX_THREADS } from "@orz/fixtures/inbox.ts";
import { Avatar, AvatarFallback } from "@orz/ui/components/avatar";
import { Button } from "@orz/ui/components/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ModuleGrid,
} from "@orz/ui/components/card";
import { Input } from "@orz/ui/components/input";
import { Kbd } from "@orz/ui/components/kbd";
import { Masthead } from "@orz/ui/components/masthead";
import { SearchInput } from "@orz/ui/components/search-input";
import { TabNav, TabNavLink } from "@orz/ui/components/tab-nav";
import { Textarea } from "@orz/ui/components/textarea";
import { Markdown } from "@orz/ui-markdown";
import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { SquarePenIcon, SunIcon } from "lucide-react";

const FOLDERS = ["Inbox", "Sent", "Drafts"];

/** The page under the bar, long enough to scroll under it. */
const withPage: Decorator = (Story) => (
  <div className="flex min-h-dvh flex-col">
    <Story />
    <ModuleGrid asChild className="flex-1">
      <main>
        {INBOX_THREADS.slice(0, 8).map((thread) => (
          <Card key={thread.id}>
            <CardHeader>
              <CardTitle>{thread.subject}</CardTitle>
            </CardHeader>
            <CardContent>
              <Markdown>{thread.messages[0]?.body ?? ""}</Markdown>
            </CardContent>
          </Card>
        ))}
      </main>
    </ModuleGrid>
  </div>
);

const meta = {
  title: "ui/Primitives/Masthead",
  component: Masthead,
  parameters: {
    guidelines: "/guidelines/foundations/surfaces/",
    layout: "fullscreen",
    // The bar sticks to the window: drawn inline, it would stick in the docs
    // page and ride that.
    docs: { story: { inline: false, iframeHeight: 520 } },
  },
  decorators: [withPage],
  args: {
    asChild: true,
    className:
      "sticky top-0 z-40 flex h-14 items-center gap-2 px-3 md:gap-6 md:px-5",
    children: (
      <header>
        <span className="font-semibold text-ui">Mail</span>
        <TabNav aria-label="Folders" className="hidden md:flex">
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
        <div className="ml-auto flex items-center gap-1 md:gap-2">
          <SearchInput
            aria-label="Search mail"
            placeholder="Search"
            className="hidden w-56 md:flex"
          />
          <Button>
            <SquarePenIcon />
            Compose
          </Button>
          <Button variant="ghost" size="icon" aria-label="Theme">
            <SunIcon />
          </Button>
          <Avatar>
            <AvatarFallback>AL</AvatarFallback>
          </Avatar>
        </div>
      </header>
    ),
  },
} satisfies Meta<typeof Masthead>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * The bar across the top of the window, the page scrolling under it: what it holds is drawn on
 * its colour, the current folder underlined under its words, and each control's focus ring
 * inside its edge, the primary key's outside it.
 */
export const Playground: Story = {};

/**
 * Each control a bar holds drawn on its colour, once as the bar's own child and once inside a
 * box of the bar's.
 */
export const WhatItHolds: Story = {
  tags: ["edge", "!autodocs"],
  args: { className: "flex flex-wrap items-center gap-3 p-3" },
  render: (args) => (
    <Masthead {...args}>
      <section aria-label="Controls on a masthead">
        <Input
          aria-label="Input, the bar's child"
          defaultValue="The bar's child"
          className="w-48"
        />
        <SearchInput
          aria-label="Search, the bar's child"
          placeholder="Search"
          className="w-48"
        />
        <Kbd>⌘K</Kbd>
        <Textarea
          aria-label="Textarea, the bar's child"
          defaultValue="The bar's child"
          className="w-48"
        />
        <Avatar aria-label="Avatar, the bar's child">
          <AvatarFallback>AL</AvatarFallback>
        </Avatar>
        <Button>The bar's child</Button>
        <TabNav aria-label="Folders, the bar's child">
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
        <div className="flex flex-wrap items-center gap-3">
          <Input
            aria-label="Input, in a box"
            defaultValue="In a box"
            className="w-48"
          />
          <SearchInput
            aria-label="Search, in a box"
            placeholder="Search"
            className="w-48"
          />
          <Kbd>⌘J</Kbd>
          <Textarea
            aria-label="Textarea, in a box"
            defaultValue="In a box"
            className="w-48"
          />
          <Avatar aria-label="Avatar, in a box">
            <AvatarFallback>BO</AvatarFallback>
          </Avatar>
          <Button>In a box</Button>
          <TabNav aria-label="Folders, in a box">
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
        </div>
      </section>
    </Masthead>
  ),
};
